import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService } from '../../services/toast.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-toast-container',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="pointer-events-none fixed right-6 bottom-6 z-[120] flex flex-col items-end gap-2.5 max-lg:right-4 max-lg:bottom-[calc(84px+env(safe-area-inset-bottom,0px))] max-lg:left-4 max-lg:items-center"
      aria-live="polite"
      aria-atomic="false"
    >
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="pointer-events-auto flex max-w-[min(400px,calc(100vw-32px))] items-center gap-2.5 rounded-[14px] border border-white/10 bg-pine-900 p-3 text-[#f7fbf5] shadow-[0_18px_38px_-16px_rgba(5,22,17,0.55)] animate-[toast-in_220ms_cubic-bezier(0.2,0.8,0.2,1)]"
          [class]="'toast toast--' + toast.kind"
          role="status"
        >
          <span
            class="inline-flex size-[30px] flex-none items-center justify-center rounded-[10px]"
            [class]="
              toast.kind === 'error'
                ? 'bg-[rgba(255,138,128,0.16)] text-[#ffb4ab]'
                : toast.kind === 'info'
                  ? 'bg-[rgba(146,188,255,0.16)] text-[#b9d4ff]'
                  : 'bg-lime/16 text-[#d6f68f]'
            "
          >
            <app-icon
              [name]="toast.kind === 'success' ? 'circle-check' : toast.kind === 'error' ? 'alert-circle' : 'info'"
              [size]="18"
            />
          </span>
          <span class="text-[13.5px] leading-[1.45] font-medium">{{ toast.message }}</span>
          <button
            type="button"
            class="ml-0.5 inline-flex size-7 flex-none cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-white/62 transition-colors duration-150 hover:bg-white/10 hover:text-white"
            (click)="toastService.dismiss(toast.id)"
            aria-label="Đóng thông báo"
          >
            <app-icon name="x" [size]="15" />
          </button>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  protected readonly toastService = inject(ToastService);
}
