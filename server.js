const express = require('express');
const cors = require('cors');
const LaunchDarkly = require('launchdarkly-node-server-sdk');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware CORS stuff
app.use(cors());
app.use(express.json());
app.use(express.static('public')); // Serve static files from public directory
app.use('/assets', express.static('src/assets')); // Serve assets from src/assets

// Initialize LaunchDarkly client
const ldClient = LaunchDarkly.init(process.env.LD_SDK_KEY || 'sdk-key-here');

// Song data, object array of all songs the app will use
const songs = [
  { id: 1, title: 'Down', artist: 'Jay Sean ft. Lil Wayne', genre: 'Pop', popularity: 95 },
  { id: 2, title: 'Do You Remember', artist: 'Jay Sean', genre: 'R&B', popularity: 88 },
  { id: 3, title: '2012', artist: 'Jay Sean', genre: 'Pop', popularity: 82 },
  { id: 4, title: 'Ride It', artist: 'Jay Sean', genre: 'R&B', popularity: 90 },
  { id: 5, title: 'Tonight', artist: 'Jay Sean', genre: 'Pop', popularity: 75 },
  { id: 6, title: 'I\'m All Yours', artist: 'Jay Sean', genre: 'R&B', popularity: 70 },
  { id: 7, title: 'Hit The Lights', artist: 'Jay Sean', genre: 'Pop', popularity: 68 },
  { id: 8, title: 'Maybe', artist: 'Jay Sean', genre: 'R&B', popularity: 65 },
  { id: 9, title: 'Down (Chasing Pluto Remix)', artist: 'Jay Sean ft. Lil Wayne', genre: 'Pop', popularity: 55 },
  { id: 10, title: 'Weekend Love', artist: 'DJ Antoine ft. Jay Sean', genre: 'Pop', popularity: 52 },
  { id: 11, title: 'Lights Off', artist: 'Jay Sean', genre: 'R&B', popularity: 48 },
  { id: 12, title: 'Where You Are', artist: 'Jay Sean', genre: 'R&B', popularity: 50 },
];

// My true personal favorite list of  songs shown when best-songs flag is ON
const favoriteSongIds = [1, 9, 6, 10, 11, 12];

// Helper function to create a LaunchDarkly user context
function createLDContext(userId, attributes = {}) {
  return {
    key: userId || 'anonymous',
    kind: 'user',
    ...attributes
  };
}

//  function to get feature flag value, will be called by other functions to check if the flag is on or off
async function getFlagValue(flagKey, context, defaultValue = false) {
  try {
    await ldClient.waitForInitialization();
    // LaunchDarkly automatically tracks exposures when variation() is called
    // on a flag that's part of an active experiment
    const value = await ldClient.variation(flagKey, context, defaultValue);
    console.log(`Flag ${flagKey} evaluation:`, { 
      flagKey, 
      userId: context.key, 
      value, 
      defaultValue,
      context 
    });
    
    // For experiments, LaunchDarkly tracks exposure automatically via variation() call
    // The exposure is counted in LaunchDarkly's system when this flag is part of an experiment
    if (flagKey === 'test-recommendations') {
      console.log(`✅ FLAG EVALUATION`);
      console.log(`   User: ${context.key}, Variation: ${value}`);
      console.log(`   If exposures aren't showing, check: 1) Experiment is running, 2) Flag is linked to experiment`);
    }
    
    return value;
  } catch (error) {
    console.error(`Error getting flag ${flagKey}:`, error);
    return defaultValue;
  }
}

// Helper function to track events for experiments
async function trackEvent(eventName, context, data = {}) {
  try {
    await ldClient.waitForInitialization();

    // LaunchDarkly SDK batches events and sends them asynchronously
    ldClient.track(eventName, context, data);
    console.log(`✓ Event tracked: ${eventName}`, { 
      userId: context.key, 
      variation: data.variation || 'N/A',
      action: data.action || 'N/A'
    });
  } catch (error) {
    console.error(`✗ Error tracking event ${eventName}:`, error);
  }
}

// Popular songs recommendation algorithm (popularity-based)
// This shows objectively popular Jay Sean tracks when the best-songs flag is OFF
function getPopularSongsRecommendations(userId, limit = 5) {
  return songs
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, limit)
    .map(song => ({ ...song, algorithm: 'popular-songs' }));
}

// Personal favorites recommendation algorithm (returns curated favorites)
// This shows hand-picked Jay Sean favorites when the best-songs flag is ON
function getPersonalFavoritesRecommendations(userId, userPreferences = {}, limit = 5) {
  // When the best-songs flag is ON, return the hand-picked favorites in order
  return favoriteSongIds
    .map(id => songs.find(song => song.id === id))
    .filter(Boolean)
    .slice(0, limit)
    .map(song => ({ ...song, algorithm: 'personal-favorites' }));
}

// Collaborative filtering recommendation (for experiment)
function getCollaborativeRecommendations(userId, limit = 5) {
  // Simulate collaborative filtering by finding similar users' preferences
  // In a real app, this would analyze user listening patterns
  const collaborativeSongs = songs.map(song => ({
    ...song,
    collaborativeScore: song.popularity + Math.random() * 15, // Simulate user similarity
    algorithm: 'collaborative'
  }));
  
  return collaborativeSongs
    .sort((a, b) => b.collaborativeScore - a.collaborativeScore)
    .slice(0, limit);
}

// Content-based recommendation (for experiment)
function getContentBasedRecommendations(userId, limit = 5) {
  // Simulate content-based by analyzing song features
  const contentBasedSongs = songs.map(song => ({
    ...song,
    contentScore: song.popularity + (song.genre === 'R&B' ? 12 : 8), // Simulate feature matching
    algorithm: 'content-based'
  }));
  
  return contentBasedSongs
    .sort((a, b) => b.contentScore - a.contentScore)
    .slice(0, limit);
}

// Routes

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Music Platform API is running' });
});

// Diagnostic endpoint to check LaunchDarkly connection
app.get('/api/ld-status', async (req, res) => {
  const sdkKey = process.env.LD_SDK_KEY;
  const isInitialized = ldClient.initialized();
  
  res.json({
    sdkKeyConfigured: !!sdkKey,
    sdkKeyPrefix: sdkKey ? sdkKey.substring(0, 10) + '...' : 'NOT SET',
    sdkKeyValid: sdkKey && sdkKey.startsWith('sdk-'),
    clientInitialized: isInitialized,
    message: !sdkKey 
      ? 'SDK key not set in environment variables'
      : !sdkKey.startsWith('sdk-')
      ? 'SDK key does not start with "sdk-" - make sure you\'re using SERVER-SIDE SDK key, not client-side'
      : !isInitialized
      ? 'SDK key may be invalid or LaunchDarkly connection failed'
      : 'LaunchDarkly client is ready'
  });
});

// Get all songs
app.get('/api/songs', (req, res) => {
  res.json(songs);
});

// Get recommendations with feature flag
app.get('/api/recommendations', async (req, res) => {
  const userId = req.query.userId || 'anonymous';
  const limit = parseInt(req.query.limit) || 5;
  
  // Create LaunchDarkly context
  const userType = req.query.userType || 'free';
  const context = createLDContext(userId, {
    email: req.query.email,
    userType: userType,
    region: req.query.region || 'US'
  });
  
  // Check if best-songs flag is enabled
  // When ON: shows personal favorites (hand-picked Jay Sean favorites)
  // When OFF: shows popular songs (objectively popular tracks)
  const showPersonalFavorites = await getFlagValue('best-songs', context, false);
  
  let recommendations;
  if (showPersonalFavorites) {
    // Use personal favorites (hand-picked favorites)
    const userPreferences = {
      preferredGenre: req.query.preferredGenre || 'Pop'
    };
    recommendations = getPersonalFavoritesRecommendations(userId, userPreferences, limit);
    
    // Track that personal favorites were shown
    await trackEvent('personal-favorites-shown', context, {
      userId,
      recommendationCount: recommendations.length
    });
  } else {
    // Use popular songs (objectively popular tracks)
    recommendations = getPopularSongsRecommendations(userId, limit);
  }
  
  res.json({
    recommendations,
    showPersonalFavorites: showPersonalFavorites,
    algorithmType: showPersonalFavorites ? 'personal-favorites' : 'popular-songs',
    userId
  });
});

// Get recommendations with experiment (A/B test)
app.get('/api/recommendations/experiment', async (req, res) => {
  const userId = req.query.userId || 'anonymous';
  const limit = parseInt(req.query.limit) || 5;
  
  // Create LaunchDarkly context
  const context = createLDContext(userId, {
    email: req.query.email,
    userType: req.query.userType || 'free',
    region: req.query.region || 'US'
  });
  
  // Get experiment variation (this will be either 'collaborative' or 'content-based')
  // This flag should be configured as an Experiment in LaunchDarkly dashboard
  // Variation A (Control): Collaborative filtering
  // Variation B (Treatment): Content-based filtering
  const experimentVariation = await getFlagValue('test-recommendations', context, 'collaborative');
  
  console.log(`🔬 EXPERIMENT: User ${userId} assigned to variation: ${experimentVariation}`);
  
  let recommendations;
  // Handle both variation names: 'collaborative'/'content-based' or 'variation 1'/'variation 2'
  if (experimentVariation === 'collaborative' || experimentVariation === 'variation 1') {
    recommendations = getCollaborativeRecommendations(userId, limit);
  } else if (experimentVariation === 'content-based' || experimentVariation === 'variation 2') {
    recommendations = getContentBasedRecommendations(userId, limit);
  } else {
    // Default fallback
    console.warn(`Unknown variation: ${experimentVariation}, using collaborative`);
    recommendations = getCollaborativeRecommendations(userId, limit);
  }
  
  // Track experiment exposure for experiment
  // LaunchDarkly uses this to know which users saw which variation


  await trackEvent('recommendation-experiment-exposure', context, {
    variation: experimentVariation,
    userId,
    recommendationCount: recommendations.length
  });
  
  // Also track the flag evaluation for experiment tracking
  // This helps LaunchDarkly correlate flag evaluations with experiment participation
  try {
    await ldClient.waitForInitialization();
    // Track that user was exposed to this variation
    // LaunchDarkly should automatically track this when variation() is called on an experiment flag,
    // but we're explicitly tracking it here for clarity
    ldClient.track('experiment-participation', context, {
      flagKey: 'test-recommendations',
      variation: experimentVariation,
      algorithm: experimentVariation
    });
    console.log(`📊 EXPERIMENT EXPOSURE TRACKED: User ${userId} → Variation ${experimentVariation}`);
  } catch (error) {
    console.error('❌ Error tracking experiment participation:', error);
  }
  
  res.json({
    recommendations,
    experimentVariation,
    userId,
    message: 'This is part of an A/B experiment comparing recommendation algorithms'
  });
});

// Simulate user engagement (for experiment metrics)
app.post('/api/engagement', async (req, res) => {
  const { userId, songId, action, variation } = req.body; // action: 'play', 'like', 'skip'
  
  const context = createLDContext(userId || 'anonymous');
  
  // Track engagement event for experiment analysis
  // This is the primary metric for the experiment - LaunchDarkly will analyze
  // which variation (collaborative vs content-based) has better engagement
  // 
 
  await trackEvent('user-engagement', context, {
    songId,
    action,
    variation: variation || 'unknown',
    timestamp: new Date().toISOString()
  });
  
  // Also track specific action types as separate events for better analysis
  if (action === 'play') {
    await trackEvent('song-played', context, {
      songId,
      variation: variation || 'unknown'
    });
  } else if (action === 'like') {
    await trackEvent('song-liked', context, {
      songId,
      variation: variation || 'unknown'
    });
  } else if (action === 'skip') {
    await trackEvent('song-skipped', context, {
      songId,
      variation: variation || 'unknown'
    });
  }
  
  res.json({ 
    success: true, 
    message: 'Engagement tracked for experiment analysis',
    userId,
    songId,
    action,
    variation: variation || 'unknown'
  });
});

// Get feature flag status for a user
app.get('/api/features', async (req, res) => {
  const userId = req.query.userId || 'anonymous';
  const userType = req.query.userType || 'free';
  
  const context = createLDContext(userId, {
    email: req.query.email,
    userType: userType,
    region: req.query.region || 'US'
  });
  
  // Check if LaunchDarkly client is initialized
  const isInitialized = ldClient.initialized();
  console.log('LaunchDarkly client initialized:', isInitialized);
  console.log('User context:', context);
  
  // Get flag value from LaunchDarkly
  // best-songs flag controls whether to show personal favorites or popular songs
  const showPersonalFavorites = await getFlagValue('best-songs', context, false);
  
  const darkMode = await getFlagValue('dark-mode', context, false);
  // For the experiment flag, use variationDetail so we can tell if the flag is actually ON or OFF
  let experimentVariation = 'collaborative';
  let experimentFlagOn = false;

  try {
    const detail = await ldClient.variationDetail('test-recommendations', context, 'collaborative');
    experimentVariation = detail.value;
    const reason = detail.reason || {};
    // When the flag is turned OFF in LaunchDarkly, reason.kind will be "OFF"
    experimentFlagOn = reason.kind !== 'OFF';
  } catch (err) {
    console.error('Error getting experiment flag detail:', err);
  }
  
  res.json({
    userId,
    ldInitialized: isInitialized,
    context,
    features: {
      'best-songs': showPersonalFavorites,
      'dark-mode': darkMode,
      'test-recommendations': experimentVariation
    },
    experimentStatus: {
      flagKey: 'test-recommendations',
      on: experimentFlagOn,
      variation: experimentVariation
    }
  });
});

// Start server
ldClient.once('ready', () => {
  console.log('LaunchDarkly client is ready!');
  app.listen(PORT, () => {
    console.log(`🎵 Music Platform API running on http://localhost:${PORT}`);
    console.log(`📊 LaunchDarkly integration active`);
  });
});

// Handle LaunchDarkly initialization errors
ldClient.on('error', (error) => {
  console.error('LaunchDarkly error:', error);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  ldClient.close();
  process.exit(0);
});

