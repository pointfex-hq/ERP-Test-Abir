import React from 'react';
import { Layers } from 'lucide-react';

interface PlaceholderPageProps {
  title: string;
  description: string;
}

export const PlaceholderPage: React.FC<PlaceholderPageProps> = ({
  title,
  description,
}) => {
  return (
    <div className="rounded-3xl border border-dashed border-gray-200 bg-white/60 p-10 opacity-65 dark:border-[#242934] dark:bg-[#13161C]/60">
      <div className="mx-auto max-w-md text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 text-gray-400 dark:bg-[#1A1E26] dark:text-gray-500">
          <Layers className="h-6 w-6" />
        </div>
        <span className="mt-4 inline-block rounded-full bg-gray-100 px-3 py-0.5 text-[11px] font-medium text-gray-500 dark:bg-[#1A1E26] dark:text-gray-400">
          Coming Soon
        </span>
        <h2 className="mt-2.5 text-xl font-semibold text-gray-700 dark:text-gray-200">
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400">
          {description}
        </p>
      </div>
    </div>
  );
};
