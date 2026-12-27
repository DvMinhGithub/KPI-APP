import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { IconComponent, IconName } from './shared/icon/icon.component';
import { ToastContainerComponent } from './shared/toast/toast-container.component';
import { ConfirmDialogComponent } from './shared/confirm/confirm-dialog.component';
import { formatLongDate, todayISO } from './utils/date.utils';

interface NavItem {
  path: string;
  label: string;
  shortLabel: string;
  hint: string;
  icon: IconName;
  step: string;
}

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    IconComponent,
    ToastContainerComponent,
    ConfirmDialogComponent,
  ],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  protected readonly navItems: readonly NavItem[] = [
    { path: '/thong-ke', label: 'Thống kê', shortLabel: 'Thống kê', hint: 'Báo cáo theo tháng', icon: 'chart', step: '01' },
    { path: '/nhap-lieu', label: 'Nhập liệu', shortLabel: 'Nhập liệu', hint: 'Chuyến đi & tăng ca', icon: 'route', step: '02' },
    { path: '/nhap-kpi', label: 'Nhập KPI', shortLabel: 'Nhập KPI', hint: 'Công việc & KPI ngày', icon: 'clipboard', step: '03' },
  ];

  protected readonly todayLabel = formatLongDate(todayISO());
  protected readonly currentYear = new Date().getFullYear();
}
