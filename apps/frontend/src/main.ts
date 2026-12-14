import './style.css';
import { createApp } from 'vue';
import { CroutonPlugin, loadRuntimeConfig } from '@ghentcdh/crouton-vue';
import { router } from './router';
import App from './App.vue';
import { useApi } from './api';
import { customComponents } from './custom-components';
import { lineCellRenderers, lineReadonlyRenderers } from './line-renderers';
import { installSaveTracking } from './lib/workflow-safety';

loadRuntimeConfig().then(() => {
  const api = useApi();
  installSaveTracking(api);
  const app = createApp(App);

  app.use(
    CroutonPlugin(api, {
      title: 'EVWRIT',
      router,
      customComponents,
      readonlyRenderers: lineReadonlyRenderers,
      cellRenderers: lineCellRenderers,
    }),
  );
  app.use(router);
  app.mount('#app');
});
