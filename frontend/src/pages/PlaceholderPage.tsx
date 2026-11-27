import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Layers } from 'lucide-react';

interface PlaceholderPageProps {
  title: string;
  description: string;
  phaseNote?: string;
}

export const PlaceholderPage: React.FC<PlaceholderPageProps> = ({
  title,
  description,
  phaseNote = 'Scheduled for upcoming development phases.',
}) => {
  return (
    <div className="rounded-3xl border border-gray-200/80 bg-white p-8 shadow-sm dark:border-[#242934] dark:bg-[#13161C] sm:p-12">
      <div className="mx-auto max-w-lg text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70 dark:bg-amber-500/15 dark:text-amber-400 dark:ring-amber-500/30">
          <Layers className="h-7 w-7" />
        </div>
        <span className="mt-5 inline-block rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600 dark:bg-[#1A1E26] dark:text-gray-300">
          Module Placeholder
        </span>
        <h2 className="mt-3 text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          {description}
        </p>
        <p className="mt-1 text-xs font-medium text-gray-400 dark:text-gray-500">
          {phaseNote}
        </p>

        <div className="mt-7">
          <Link
            to="/people"
            className="inline-flex items-center gap-2 rounded-xl bg-[#111317] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-black dark:bg-amber-500 dark:text-[#111317] dark:hover:bg-amber-400"
          >
            <span>Go to People Management</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  );
};
