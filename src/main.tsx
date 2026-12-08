import { render } from 'preact';
import { App } from './app/App.tsx';
import './app/styles.css';

render(<App />, document.getElementById('app')!);

// Ask the browser to keep your data even when the phone is low on space.
if (navigator.storage?.persist) navigator.storage.persisted().then((p) => p || navigator.storage.persist());
