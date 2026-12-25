import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import Aplikasi from './Aplikasi.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Aplikasi />
  </StrictMode>
);
