import { render } from '@solidjs/web';
import { App } from './app';
const root = document.getElementById('root')!;
root.replaceChildren();
render(() => <App />, root);
