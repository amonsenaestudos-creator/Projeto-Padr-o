import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './app/App';
import '@fontsource-variable/inter';
import './styles/index.css';

// BASE_URL reflete o `base` do Vite (ex.: '/Projeto-Padr-o/' no GitHub Pages).
// O basename do router não deve terminar com barra.
const routerBase = import.meta.env.BASE_URL.replace(/\/$/, '');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={routerBase || undefined}>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
