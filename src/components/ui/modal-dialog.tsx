import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type ModalDialogSize = "sm" | "md" | "lg" | "xl" | "2xl" | "full";

export interface ModalDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string | React.ReactNode;
  description?: string | React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  size?: ModalDialogSize;
  error?: string | null;
  children: React.ReactNode;
  onSubmit?: (e: React.FormEvent) => void;
  isSubmitting?: boolean;
  submitText?: string;
  submitIcon?: React.ReactNode;
  cancelText?: string;
  footer?: React.ReactNode;
  className?: string;
  contentClassName?: string;
  headerAccent?: "primary" | "amber" | "emerald" | "blue" | "purple" | "rose" | "none";
}

const SIZE_CLASSES: Record<ModalDialogSize, string> = {
  sm: "sm:max-w-[460px]",
  md: "sm:max-w-[580px]",
  lg: "sm:max-w-[720px]",
  xl: "sm:max-w-[880px]",
  "2xl": "sm:max-w-[1060px]",
  full: "sm:max-w-[95vw] h-[92vh]",
};

const ACCENT_CLASSES: Record<NonNullable<ModalDialogProps["headerAccent"]>, { iconBg: string; iconText: string }> = {
  primary: {
    iconBg: "bg-primary/10",
    iconText: "text-primary",
  },
  amber: {
    iconBg: "bg-warning/10",
    iconText: "text-warning",
  },
  emerald: {
    iconBg: "bg-success/10",
    iconText: "text-success",
  },
  blue: {
    iconBg: "bg-info/10",
    iconText: "text-info",
  },
  purple: {
    iconBg: "bg-purple-500/10",
    iconText: "text-purple-600 dark:text-purple-400",
  },
  rose: {
    iconBg: "bg-destructive/10",
    iconText: "text-destructive",
  },
  none: {
    iconBg: "bg-muted",
    iconText: "text-foreground",
  },
};

export function ModalDialog({
  isOpen,
  onClose,
  title,
  description,
  icon,
  badge,
  size = "md",
  error,
  children,
  onSubmit,
  isSubmitting = false,
  submitText = "Zapisz Zmiany",
  submitIcon = <CheckCircle2 className="size-3.5" />,
  cancelText = "Anuluj",
  footer,
  className,
  contentClassName,
  headerAccent = "primary",
}: ModalDialogProps) {
  const accent = ACCENT_CLASSES[headerAccent] || ACCENT_CLASSES.primary;
  const isForm = Boolean(onSubmit);

  const dialogHeaderContent = (
    <div className="px-5 pb-1 pt-5 shrink-0 select-none">
      <DialogHeader>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {icon && (
              <div className={cn("p-2.5 rounded-lg shrink-0", accent.iconBg, accent.iconText)}>
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <DialogTitle className="text-base font-bold text-foreground tracking-tight leading-snug">
                  {title}
                </DialogTitle>
                {badge}
              </div>
              {description && (
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  {description}
                </DialogDescription>
              )}
            </div>
          </div>
        </div>
      </DialogHeader>
    </div>
  );

  const errorBanner = error ? (
    <div role="alert" className="p-2.5 text-xs text-destructive bg-destructive/10 rounded-md border border-destructive/20 font-medium flex items-center gap-2 mb-3 shrink-0">
      <AlertCircle className="size-4 shrink-0 text-destructive" />
      <span>{error}</span>
    </div>
  ) : null;

  const defaultFooter = (
    <DialogFooter className="p-3 px-5 border-t border-border flex items-center justify-end gap-2 shrink-0">
      <Button
        type="button"
        variant="outline"
        onClick={onClose}
        disabled={isSubmitting}
      >
        {cancelText}
      </Button>
      {onSubmit && (
        <Button type="submit" disabled={isSubmitting} className="min-w-[120px] font-bold">
          {isSubmitting ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              <span>Zapisywanie...</span>
            </>
          ) : (
            <>
              {submitIcon}
              <span>{submitText}</span>
            </>
          )}
        </Button>
      )}
    </DialogFooter>
  );

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent
        closeDisabled={isSubmitting}
        className={cn(
          "p-0 overflow-hidden border border-border shadow-xl max-h-[92vh] flex flex-col rounded-2xl bg-card",
          SIZE_CLASSES[size],
          className
        )}
      >
        {dialogHeaderContent}

        {isForm ? (
          <form noValidate onSubmit={onSubmit} className="flex flex-col flex-1 overflow-hidden min-h-0">
            <div className={cn("p-5 overflow-y-auto flex-1 text-xs space-y-4", contentClassName)}>
              {errorBanner}
              {children}
            </div>
            {footer !== undefined ? footer : defaultFooter}
          </form>
        ) : (
          <div className="flex flex-col flex-1 overflow-hidden min-h-0">
            <div className={cn("p-5 overflow-y-auto flex-1 text-xs space-y-4", contentClassName)}>
              {errorBanner}
              {children}
            </div>
            {footer !== undefined ? footer : defaultFooter}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
