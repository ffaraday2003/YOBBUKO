import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import Demo from './Demo';
import './styles.css';
import './demo.css';

const Root = window.location.pathname === '/demo' ? Demo : App;
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><Root /></React.StrictMode>
);