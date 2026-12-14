import Header from './Header';

interface PageTemplateProps {
  children?: React.ReactNode;
  fullWidth?: boolean;
  visibleHeaderButtons?: boolean;
}

export default function PageTemplate({
  children,
  fullWidth = false,
  visibleHeaderButtons = true,
}: PageTemplateProps) {
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col items-center">
      <div className="shrink-0 w-full">
        <Header visibleHeaderButtons={visibleHeaderButtons} />
      </div>
      <div className="flex-1 min-h-0 w-full bg-surface">
        <div className={`flex h-full w-full min-w-0 flex-col ${fullWidth ? '' : 'site-container'}`}>
          {children}
        </div>
      </div>
    </div>
  );
}
