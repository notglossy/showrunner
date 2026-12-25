'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import { Button } from '@/components/ui';

type Proceed = () => void;

interface DraftNavigationContextValue {
  isDirty: boolean;
  setGuardDirty: (key: string, dirty: boolean) => void;
  guardNavigation: (proceed: Proceed) => void;
}

const DraftNavigationContext = createContext<DraftNavigationContextValue>({
  isDirty: false,
  setGuardDirty: () => {},
  guardNavigation: (proceed) => proceed(),
});

/** Registers a dirty draft with the nearest DraftNavigationProvider for unsaved-changes prompts. */
export function useDraftNavigationGuard(dirty: boolean): void {
  const key = useId();
  const { setGuardDirty } = useContext(DraftNavigationContext);

  useEffect(() => {
    setGuardDirty(key, dirty);
    return () => setGuardDirty(key, false);
  }, [key, dirty, setGuardDirty]);
}

/** Returns a guard function that runs `proceed` immediately or after the user confirms discarding. */
export function useDraftNavigation(): (proceed: Proceed) => void {
  return useContext(DraftNavigationContext).guardNavigation;
}

type DraftLinkProps = ComponentProps<typeof Link>;

function formatHref(href: DraftLinkProps['href']): string {
  if (typeof href === 'string') return href;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(href.query ?? {})) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, String(item));
    } else {
      params.append(key, String(value));
    }
  }
  const query = params.toString();
  const hash = href.hash ? `#${href.hash.replace(/^#/, '')}` : '';
  return `${href.pathname ?? ''}${query ? `?${query}` : ''}${hash}`;
}

/**
 * Next Link with an unsaved-changes prompt for same-tab navigations away from a dirty draft.
 * Modifier clicks, new-tab targets and same-URL links pass straight through to Next.
 */
export function DraftLink({
  href,
  replace,
  scroll,
  transitionTypes,
  target,
  onNavigate,
  ref,
  children,
  ...props
}: DraftLinkProps) {
  const { isDirty, guardNavigation } = useContext(DraftNavigationContext);
  const router = useRouter();

  function handleNavigate(event: { preventDefault: () => void }) {
    const url = new URL(formatHref(href), window.location.href);
    const sameUrl =
      url.pathname === window.location.pathname && url.search === window.location.search;
    const newTab = Boolean(target && target !== '_self');

    if (!isDirty || sameUrl || newTab) {
      onNavigate?.(event);
      return;
    }

    event.preventDefault();
    const destination = `${url.pathname}${url.search}${url.hash}`;
    guardNavigation(() => {
      let prevented = false;
      onNavigate?.({
        preventDefault: () => {
          prevented = true;
        },
      });
      if (prevented) return;
      if (replace) router.replace(destination, { scroll, transitionTypes });
      else router.push(destination, { scroll, transitionTypes });
    });
  }

  return (
    <Link
      ref={ref}
      href={href}
      replace={replace}
      scroll={scroll}
      transitionTypes={transitionTypes}
      target={target}
      onNavigate={handleNavigate}
      {...props}
    >
      {children}
    </Link>
  );
}

/**
 * Shared unsaved-changes guard for dashboard navigation controls and logout.
 * Uses a modal native dialog (Stay by default, Escape cancels, focus restored) and beforeunload.
 */
export function DraftNavigationProvider({ children }: { children: ReactNode }) {
  const dirtyKeys = useRef(new Set<string>());
  const [isDirty, setIsDirty] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stayRef = useRef<HTMLButtonElement>(null);
  const pendingRef = useRef<Proceed | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  const setGuardDirty = useCallback((key: string, dirty: boolean) => {
    const keys = dirtyKeys.current;
    if (dirty) keys.add(key);
    else keys.delete(key);
    const next = keys.size > 0;
    setIsDirty((prev) => (prev === next ? prev : next));
  }, []);

  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const guardNavigation = useCallback(
    (proceed: Proceed) => {
      if (!isDirty) {
        proceed();
        return;
      }
      const dialog = dialogRef.current;
      if (!dialog) return;
      pendingRef.current = proceed;
      if (!dialog.open) {
        restoreFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        dialog.showModal();
      }
      stayRef.current?.focus();
    },
    [isDirty],
  );

  function closeDialog() {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    const previous = restoreFocusRef.current;
    restoreFocusRef.current = null;
    previous?.focus();
  }

  function stay() {
    pendingRef.current = null;
    closeDialog();
  }

  function discard() {
    const proceed = pendingRef.current;
    pendingRef.current = null;
    closeDialog();
    proceed?.();
  }

  return (
    <DraftNavigationContext.Provider value={{ isDirty, setGuardDirty, guardNavigation }}>
      {children}
      <dialog
        ref={dialogRef}
        aria-labelledby="draft-navigation-title"
        aria-describedby="draft-navigation-description"
        onCancel={(event) => {
          event.preventDefault();
          stay();
        }}
        onClose={() => {
          pendingRef.current = null;
        }}
        className="bg-ground text-ink border-graphite fixed inset-0 m-auto h-fit max-h-[90vh] w-[calc(100%-2rem)] max-w-md rounded border p-6 backdrop:bg-black/50"
      >
        <h2 id="draft-navigation-title" className="text-lg font-medium">
          Discard unsaved changes?
        </h2>
        <p id="draft-navigation-description" className="text-subtle mt-2 text-sm">
          You have unsaved changes. If you leave this page now, your changes will be lost.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button ref={stayRef} variant="secondary" onClick={stay}>
            Stay
          </Button>
          <Button variant="danger" onClick={discard}>
            Discard changes
          </Button>
        </div>
      </dialog>
    </DraftNavigationContext.Provider>
  );
}
