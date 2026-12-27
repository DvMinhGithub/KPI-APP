import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core';
import { ConfirmService } from '../../services/confirm.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-confirm-dialog',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (confirmService.request(); as request) {
      <div
        class="fixed inset-0 z-[110] grid place-items-center bg-[#061612]/48 p-5 backdrop-blur-[4px] animate-[fade-in_160ms_ease]"
        (click)="confirmService.respond(false)"
      >
        <div
          class="dialog w-[min(440px,100%)] rounded-[22px] border border-white/60 bg-white p-[26px] shadow-[0_32px_64px_-24px_rgba(5,24,18,0.5)] animate-[dialog-in_200ms_cubic-bezier(0.2,0.8,0.2,1)] max-[520px]:p-[22px]"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-message"
          (click)="$event.stopPropagation()"
        >
          <div
            class="mb-4 inline-flex size-[46px] items-center justify-center rounded-[14px]"
            [class]="
              request.tone === 'danger' ? 'bg-red-soft text-[#c34742]' : 'bg-[#eaf5ef] text-[#14795c]'
            "
          >
            <app-icon [name]="request.tone === 'danger' ? 'alert-circle' : 'info'" [size]="22" />
          </div>
          <div>
            <h2 id="confirm-dialog-title" class="mb-2 text-[19px] font-bold tracking-[-0.02em] text-ink">
              {{ request.title }}
            </h2>
            <p id="confirm-dialog-message" class="text-sm leading-[1.6] text-ink-2">{{ request.message }}</p>
          </div>
          <div class="mt-6 flex justify-end gap-2.5 max-[520px]:flex-col-reverse">
            <button
              type="button"
              class="inline-flex h-11 items-center justify-center rounded-[13px] border border-line-strong bg-surface px-[18px] text-[13.5px] leading-none font-semibold whitespace-nowrap text-ink shadow-[0_1px_2px_rgba(15,35,28,0.04)] transition duration-150 hover:bg-surface-soft max-[520px]:w-full"
              (click)="confirmService.respond(false)"
            >
              {{ request.cancelLabel || 'Ở lại' }}
            </button>
            <button
              type="button"
              class="inline-flex h-11 items-center justify-center rounded-[13px] border border-transparent px-[18px] text-[13.5px] leading-none font-semibold whitespace-nowrap transition duration-150 max-[520px]:w-full"
              [class]="
                request.tone === 'danger'
                  ? 'bg-red text-white hover:bg-[#b53a35]'
                  : 'bg-pine-900 text-white hover:bg-pine-800'
              "
              (click)="confirmService.respond(true)"
            >
              {{ request.confirmLabel || 'Tiếp tục' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  protected readonly confirmService = inject(ConfirmService);

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.confirmService.respond(false);
  }
}
