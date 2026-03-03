const API_BASE = 'http://localhost:3000';
let currentExperimentVariation = null;

// Human-readable description of each experiment variation and its filtering strategy
function describeExperimentVariation(variation) {
    switch (variation) {
        case 'collaborative':
        case 'variation 1': // handle LD default value if not renamed
            return 'Collaborative filtering — uses similar users plus popularity to rank songs';
        case 'content-based':
        case 'variation 2': // handle LD default value if not renamed
            return 'Content‑based filtering — uses song features (genre + popularity, with R&B boosted)';
        default:
            return `Experiment variation: ${variation}`;
    }
}

// Short label used inline on each track (just the variation name)
function shortExperimentLabel(variation) {
    if (!variation) return '';
    if (variation === 'collaborative' || variation === 'variation 1') {
        return 'collaborative';
    }
    if (variation === 'content-based' || variation === 'variation 2') {
        return 'content-based';
    }
    return variation;
}

async function loadFeatures() {
    const userId = document.getElementById('userId').value;
    const userEmail = document.getElementById('userEmail').value;
    const region = document.getElementById('region').value;

    try {
        const params = new URLSearchParams({
            userId,
            ...(userEmail && { email: userEmail }),
            region
        });

        const response = await fetch(`${API_BASE}/api/features?${params}`);
        const data = await response.json();

        displayFeatureStatus(data);
        
        if (data.features['dark-mode']) {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
    } catch (error) {
        console.error('Error loading features:', error);
    }
}

function displayFeatureStatus(data) {
    const container = document.getElementById('featureStatus');
    container.classList.add('visible');

    const pills = Object.entries(data.features).map(([key, value]) => {
        let isOn;
        let label;
        let display;

        // Special handling for the experiment flag so we can clearly show ON/OFF and variation
        if (key === 'test-recommendations' && data.experimentStatus) {
            isOn = data.experimentStatus.on;
            label = 'Experiment';
            const variation = data.experimentStatus.variation;
            display = isOn
                ? `ON — ${variation}`
                : `OFF — ${variation}`;
        } else {
            isOn = value === true || (typeof value === 'string' && value !== 'collaborative');
            label = key.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
            display = typeof value === 'boolean'
                ? (value ? 'On' : 'Off')
                : value;
        }

        return `<span class="flag-pill ${isOn ? 'on' : 'off'}">
                    <span class="dot"></span>${label}: ${display}
                </span>`;
    }).join('');

    container.innerHTML = `<span class="flag-bar-label">Active Flags</span>${pills}`;
}

async function loadRecommendations() {
    const userId = document.getElementById('userId').value;
    const userEmail = document.getElementById('userEmail').value;
    const region = document.getElementById('region').value;

    setLoading('Loading recommendations...');

    try {
        const params = new URLSearchParams({
            userId,
            ...(userEmail && { email: userEmail }),
            region,
            limit: 6
        });

        const response = await fetch(`${API_BASE}/api/recommendations?${params}`);
        const data = await response.json();

        currentExperimentVariation = null;
        
        // The best-songs flag controls the recommendation algorithm:
        // ON = personal favorites (hand-picked Jay Sean favorites)
        // OFF = popular songs (objectively popular tracks)
        document.getElementById('recommendationsLabel').textContent =
            data.showPersonalFavorites
                ? 'Personal Favorites — My own personal Jay Sean favorites'
                : 'Popular Songs — Most‑played Jay Sean tracks worldwide';

        setAlgoStrip(
            data.showPersonalFavorites
                ? 'Personal favorites (best-songs flag: on)'
                : 'Popular songs based on global charts (best-songs flag: off)'
        );
        displayRecommendations(data.recommendations, data.showPersonalFavorites);
    } catch (error) {
        document.getElementById('recommendations').innerHTML =
            `<div class="error-bar">Failed to load recommendations: ${error.message}</div>`;
    }
}

async function loadExperiment() {
    const userId = document.getElementById('userId').value;
    const userEmail = document.getElementById('userEmail').value;
    const region = document.getElementById('region').value;

    setLoading('Loading experiment...');

    try {
        const params = new URLSearchParams({
            userId,
            ...(userEmail && { email: userEmail }),
            region,
            limit: 6
        });
        const response = await fetch(`${API_BASE}/api/recommendations/experiment?${params}`);
        const data = await response.json();

        currentExperimentVariation = data.experimentVariation;
        
        document.getElementById('recommendationsLabel').textContent =
            `A/B Experiment — ${data.experimentVariation} filtering`;

        // Show a human-readable explanation of what this variation does
        setAlgoStrip(describeExperimentVariation(data.experimentVariation));
        displayRecommendations(data.recommendations, false, data.experimentVariation);
    } catch (error) {
        document.getElementById('recommendations').innerHTML =
            `<div class="error-bar">Failed to load experiment: ${error.message}</div>`;
    }
}

function setLoading(msg) {
    document.getElementById('recommendations').innerHTML =
        `<div class="state-message">${msg}</div>`;
    setAlgoStrip(null);
}

function setAlgoStrip(text) {
    const strip = document.getElementById('algoStrip');
    const val = document.getElementById('algoValue');
    if (text) {
        strip.classList.add('visible');
        val.textContent = text;
    } else {
        strip.classList.remove('visible');
    }
}

function displayRecommendations(recommendations, showPersonalFavorites, experimentVariation = null) {
    const container = document.getElementById('recommendations');
    
    // Hide/show popularity header based on whether showing personal favorites
    const popularityHeader = document.querySelector('.tracklist-header .col-score');
    if (popularityHeader) {
        if (showPersonalFavorites) {
            popularityHeader.style.display = 'none';
        } else {
            popularityHeader.style.display = '';
        }
    }
    
    if (!recommendations || recommendations.length === 0) {
        container.innerHTML = '<div class="state-message"><strong>No tracks found</strong>Try adjusting your profile settings</div>';
        return;
    }

    container.innerHTML = recommendations.map((song, index) => {
        const algorithmLabel = experimentVariation
            ? shortExperimentLabel(experimentVariation)
            : (showPersonalFavorites
                ? 'Personal favorites'
                : (song.algorithm || 'popular-songs'));

        // Hide popularity for personal favorites
        const showPopularity = !showPersonalFavorites;

        return `
                <div class="track-row">
                    <div class="track-num-wrap">
                        <span class="track-num">${index + 1}</span>
                        <span class="track-play-icon">&#9654;</span>
                </div>
                    <div class="track-info">
                        <div class="track-title">${song.title}</div>
                        <div class="track-artist">${song.artist} <span class="algorithm-tag">${algorithmLabel}</span></div>
                        </div>
                    <div class="track-genre">${song.genre}</div>
                    ${showPopularity ? `
                    <div class="track-score">
                        ${song.popularity}
                        <div class="bar"><div class="bar-fill" style="width:${song.popularity}%"></div></div>
                        </div>
                    ` : '<div class="track-score"></div>'}
                    <div class="track-actions">
                        <button class="action-btn play" onclick="trackEngagement(${song.id}, 'play')">Play</button>
                        <button class="action-btn like" onclick="trackEngagement(${song.id}, 'like')">Like</button>
                        <button class="action-btn" onclick="trackEngagement(${song.id}, 'skip')">Skip</button>
                    </div>
                </div>
            `;
    }).join('');
}

async function trackEngagement(songId, action) {
    const userId = document.getElementById('userId').value;
    try {
        await fetch(`${API_BASE}/api/engagement`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                userId,
                songId,
                action,
                variation: currentExperimentVariation
            })
        });
        console.log(`Tracked: ${action} on song ${songId} (variation: ${currentExperimentVariation || 'none'})`);
    } catch (error) {
        console.error('Error tracking engagement:', error);
    }
}

window.addEventListener('load', () => {
    loadFeatures();
});


