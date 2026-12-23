import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import './index.css';
import Root from './Root.tsx';
import { GlossaryProvider } from './ui/glossary.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GlossaryProvider>
      <Root />
    </GlossaryProvider>
  </StrictMode>,
);
