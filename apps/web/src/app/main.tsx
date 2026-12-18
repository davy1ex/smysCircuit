import { createRoot } from 'react-dom/client';
import '@xyflow/react/dist/style.css';
import 'katex/dist/katex.min.css';
import './theme.css';
import './circuit-layout.css';
import './workspace-shell.css';
import {SettingsProvider} from './settings-provider.tsx';
import { Workspace } from '../pages/workbench/index.tsx';
createRoot(document.getElementById('root')!).render(<SettingsProvider><Workspace /></SettingsProvider>);
