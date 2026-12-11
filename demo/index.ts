import icons from 'virtual:cached-icons';
import { createApp } from 'vue';

import { provideIcons } from '../src/provided';

import CachedIconDemoApp from './cached-icon-demo.vue';

provideIcons(icons);

const app = createApp(CachedIconDemoApp);

app.mount('#app');
