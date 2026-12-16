import { createRoot } from 'react-dom/client';
import '@xyflow/react/dist/style.css';
import './theme.css';
import { Workbench } from '../pages/workbench/index.tsx';
createRoot(document.getElementById('root')!).render(<Workbench />);
