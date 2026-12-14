import { useEffect, useRef, useTransition, type Ref } from 'react';

export type SearchResultFocusProps = {
  ref: Ref<HTMLParagraphElement>;
  searchPending: boolean;
  submitSearch: (navigate: () => void) => void;
};

/** Arama formunun başlattığı gezinme bitince yeni sonuç sayısına odaklanır. */
export function useSearchResultFocus(): SearchResultFocusProps {
  const result = useRef<HTMLParagraphElement>(null);
  const requested = useRef(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (pending || !requested.current) return;
    requested.current = false;
    result.current?.focus();
  }, [pending]);

  function submit(navigate: () => void) {
    requested.current = true;
    startTransition(navigate);
  }

  return { ref: result, searchPending: pending, submitSearch: submit };
}
