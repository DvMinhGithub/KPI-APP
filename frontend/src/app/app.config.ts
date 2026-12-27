import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { routes } from './app.routes';
import { API_SERVICE } from './services/api.service';
import { LocalApiService } from './services/local-api.service';
// import { HttpApiService } from './services/http-api.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' }),
    ),
    // Giai đoạn 1 dùng localStorage. Giai đoạn 2 chỉ cần đổi 1 dòng provider bên dưới.
    provideHttpClient(),
    // ⭐ Đổi 1 dòng này khi chuyển sang BE thật:
    { provide: API_SERVICE, useClass: LocalApiService },
    // { provide: API_SERVICE, useClass: HttpApiService },
  ],
};
