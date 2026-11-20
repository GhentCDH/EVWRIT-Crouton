import './style.css';
import { createApp } from 'vue';
import { CroutonPlugin, loadRuntimeConfig } from '@ghentcdh/crouton-vue';
import { router } from './router';
import App from './App.vue';
import { useApi } from './api';
import { customComponents } from './custom-components';

loadRuntimeConfig().then(() => {
  const api = useApi();
  const app = createApp(App);

  app.use(
    CroutonPlugin(api, {
      title: 'EVWRIT',
      router,
      customComponents,
    }),
  );
  app.use(router);
  app.mount('#app');
});
