import { type ReactNode, useContext } from 'react';
import { NavigateContext } from './navigate';

export function AppLink({
  href,
  className,
  children,
  ...rest
}: {
  href: string;
  className?: string;
  children: ReactNode;
  lang?: string;
  'aria-label'?: string;
  'aria-current'?: 'page' | undefined;
}) {
  const navigate = useContext(NavigateContext);
  return (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        navigate(href);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
