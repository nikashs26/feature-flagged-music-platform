import React, { useEffect } from 'react';
import { LDProvider, useLDClient, useFlags } from 'launchdarkly-react-client-sdk';

// Main App Component with LaunchDarkly Integration
function MusicPlatformApp() {
  const ldClient = useLDClient();
  const flags = useFlags();

  // Track event to validate SDK connectivity
  useEffect(() => {
    if (ldClient) {
      // Track custom event with 'source: cursor' to validate configuration
      // The context is automatically provided by LDProvider
      ldClient.track('sdk-initialized', { source: 'cursor' });
      console.log('LaunchDarkly React SDK initialized and tracked event with source: cursor');
    }
  }, [ldClient]);

  // Evaluate a flag to validate SDK is working
  useEffect(() => {
    if (ldClient && flags) {
      // Example: Check if dark-mode flag exists (even if false)
      console.log('Flags loaded:', flags);
    }
  }, [ldClient, flags]);

  return (
    <div className="container">
      <header>
        <h1>🎵 Jay Sean Music Platform</h1>
        <p>Powered by LaunchDarkly Feature Flags</p>
        {ldClient && <p style={{ fontSize: '0.9em', opacity: 0.8 }}>✓ LaunchDarkly React SDK Connected</p>}
      </header>
      
      <div className="user-controls">
        <input type="text" id="userId" placeholder="User ID" defaultValue="JaySeanLDfan" />
        <input type="email" id="userEmail" placeholder="Email (optional)" />
        <select id="userType">
          <option value="free">Free User</option>
          <option value="premium">Premium User</option>
        </select>
        <select id="region">
          <option value="US">US</option>
          <option value="UK">UK</option>
          <option value="IN">India</option>
        </select>
        <button onClick={() => window.loadFeatures()}>Load Features</button>
        <button onClick={() => window.loadRecommendations()}>Get Recommendations</button>
        <button onClick={() => window.loadExperiment()}>Get Experiment Recommendations</button>
      </div>

      <div id="featureStatus" className="feature-status" style={{ display: 'none' }}></div>
      <div id="recommendations" className="recommendations"></div>
    </div>
  );
}

// LaunchDarkly Provider Wrapper
function App() {
  const clientSideID = process.env.REACT_APP_LAUNCHDARKLY_CLIENT_ID || process.env.LAUNCHDARKLY_CLIENT_ID;
  
  if (!clientSideID) {
    return (
      <div style={{ padding: '20px', color: 'white', textAlign: 'center' }}>
        <h2>LaunchDarkly Client ID not configured</h2>
        <p>Please set REACT_APP_LAUNCHDARKLY_CLIENT_ID in your environment variables</p>
      </div>
    );
  }

  const user = {
    key: 'user-123',
    name: 'Demo User'
  };

  return (
    <LDProvider
      clientSideID={clientSideID}
      user={user}
      options={{
        bootstrap: 'localStorage'
      }}
    >
      <MusicPlatformApp />
    </LDProvider>
  );
}

export default App;

