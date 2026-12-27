import { Routes } from '@angular/router';
import type { NhapKpiComponent } from './pages/nhap-kpi/nhap-kpi.component';
import type { NhapLieuComponent } from './pages/nhap-lieu/nhap-lieu.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'thong-ke' },
  {
    path: 'thong-ke',
    title: 'Thống kê · KPI Tracker',
    loadComponent: () => import('./pages/thong-ke/thong-ke.component').then((m) => m.ThongKeComponent),
  },
  {
    path: 'nhap-lieu',
    title: 'Nhập liệu · KPI Tracker',
    loadComponent: () => import('./pages/nhap-lieu/nhap-lieu.component').then((m) => m.NhapLieuComponent),
    canDeactivate: [(component: NhapLieuComponent) => component.canDeactivate()],
  },
  {
    path: 'nhap-kpi',
    title: 'Nhập KPI · KPI Tracker',
    loadComponent: () => import('./pages/nhap-kpi/nhap-kpi.component').then((m) => m.NhapKpiComponent),
    canDeactivate: [(component: NhapKpiComponent) => component.canDeactivate()],
  },
  { path: '**', redirectTo: 'thong-ke' },
];
