import { Injectable, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly current = signal<ConfirmOptions | null>(null);
  readonly request = this.current.asReadonly();
  private resolver: ((accepted: boolean) => void) | null = null;

  /** Mở hộp thoại xác nhận, trả về Promise<boolean> (true nếu người dùng đồng ý). */
  ask(options: ConfirmOptions): Promise<boolean> {
    this.resolver?.(false);
    this.current.set(options);
    return new Promise<boolean>((resolve) => {
      this.resolver = resolve;
    });
  }

  respond(accepted: boolean): void {
    if (!this.current()) return;
    const resolver = this.resolver;
    this.resolver = null;
    this.current.set(null);
    resolver?.(accepted);
  }
}
