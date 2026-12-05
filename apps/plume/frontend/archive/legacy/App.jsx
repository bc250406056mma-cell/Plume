import React from 'react';
import useHealth from './useHealth';

export default function App() {
  const health = useHealth();
  return (
    <div style={{fontFamily: 'system-ui', padding: '2rem'}}>
      <h1>Personal Knowledge Hub</h1>
      <p>Backend health: <strong>{health}</strong></p>
    </div>
  );
}