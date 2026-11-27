import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Lock, Search, X } from 'lucide-react';
import { Role } from '../../types';

interface RoleMultiSelectProps {
  roles: Role[];
  selectedRoleIds: number[];
  disabled?: boolean;
  onChange: (nextRoleIds: number[]) => void;
}

export const RoleMultiSelect: React.FC<RoleMultiSelectProps> = ({
  roles,
  selectedRoleIds,
  disabled = false,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const selectedSet = new Set(selectedRoleIds);
  const selectedRoles = roles.filter((r) => selectedSet.has(r.id));
  const filteredRoles = roles.filter((r) =>
    r.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const toggleRole = (role: Role) => {
    if (disabled) return;
    if (role.isProtected && selectedSet.has(role.id)) {
      // Protected CEO role cannot be stripped of system privileges
      return;
    }

    if (selectedSet.has(role.id)) {
      onChange(selectedRoleIds.filter((id) => id !== role.id));
    } else {
      onChange([...selectedRoleIds, role.id]);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <div className="flex flex-wrap items-center gap-1.5">
        {selectedRoles.length === 0 ? (
          <span className="text-xs text-gray-400 dark:text-gray-500">
            No designations
          </span>
        ) : (
          selectedRoles.map((role) => (
            <span
              key={role.id}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-medium ${
                role.isProtected
                  ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                  : 'border-gray-200 bg-gray-100 text-gray-800 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-200'
              }`}
            >
              {role.isProtected && <Lock className="h-2.5 w-2.5" />}
              <span>{role.name}</span>
              {!disabled && !role.isProtected && (
                <button
                  type="button"
                  onClick={() => toggleRole(role)}
                  className="ml-0.5 rounded p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white"
                  aria-label={`Remove ${role.name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))
        )}

        {!disabled && (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg border border-dashed border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-600 transition hover:border-gray-400 hover:text-gray-900 dark:border-[#323846] dark:text-gray-300 dark:hover:border-amber-400 dark:hover:text-amber-300"
          >
            <span>Select</span>
            <ChevronDown className="h-3 w-3" />
          </button>
        )}
      </div>

      {open && !disabled && (
        <div className="absolute left-0 z-30 mt-2 w-64 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl dark:border-[#242934] dark:bg-[#13161C]">
          <div className="border-b border-gray-100 p-2 dark:border-[#242934]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search designations..."
                autoFocus
                className="w-full rounded-lg border border-gray-200 bg-gray-50 py-1.5 pl-8 pr-2.5 text-xs text-gray-900 outline-none focus:border-gray-900 dark:border-[#242934] dark:bg-[#1A1E26] dark:text-gray-100 dark:focus:border-amber-400"
              />
            </div>
          </div>

          <div className="max-h-52 overflow-y-auto p-1.5">
            {filteredRoles.length === 0 ? (
              <p className="px-2.5 py-3 text-center text-xs text-gray-400">
                No matching roles
              </p>
            ) : (
              filteredRoles.map((role) => {
                const checked = selectedSet.has(role.id);
                const locked = Boolean(role.isProtected && checked);

                return (
                  <button
                    key={role.id}
                    type="button"
                    disabled={locked}
                    onClick={() => toggleRole(role)}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                      locked
                        ? 'cursor-not-allowed opacity-75'
                        : 'hover:bg-gray-100 dark:hover:bg-[#1A1E26]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          checked
                            ? 'border-[#111317] bg-[#111317] text-white dark:border-amber-500 dark:bg-amber-500 dark:text-[#111317]'
                            : 'border-gray-300 dark:border-[#323846]'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        {role.name}
                      </span>
                    </div>
                    {role.isProtected && (
                      <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                        Protected
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
