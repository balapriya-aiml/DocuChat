import {
  BookOpen,
  FileText,
  LayoutDashboard,
  MessageSquare,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type { PageRoute } from '../types/rag.ts';

interface SidebarProps {
  activePage: PageRoute;
  onNavigate: (page: PageRoute) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  documentCount: number;
  chunkCount: number;
}

const NAV_ITEMS: Array<{ id: PageRoute; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'documents', label: 'My Documents', icon: FileText },
  { id: 'chat', label: 'Chat With Documents', icon: MessageSquare },
  { id: 'retrieval', label: 'Retrieval Details', icon: Search },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'about', label: 'About Project', icon: BookOpen },
];

export function Sidebar({
  activePage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  documentCount,
  chunkCount,
}: SidebarProps) {
  const handleSelect = (id: PageRoute) => {
    onNavigate(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#0F1F38]/30 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#E2E8F0] bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Primary navigation"
      >
        <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-5">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="28" height="28" rx="6" fill="#2563EB" />
              <path
                d="M8 9.5C8 8.67157 8.67157 8 9.5 8H16L20 12V18.5C20 19.3284 19.3284 20 18.5 20H9.5C8.67157 20 8 19.3284 8 18.5V9.5Z"
                fill="white"
                fillOpacity="0.95"
              />
              <path d="M11 13.5H17M11 16.5H14.5" stroke="#2563EB" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            <span className="font-display text-[17px] font-bold tracking-tight text-[#0F1F38] whitespace-nowrap">
              DocuChat
            </span>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#475569] hover:bg-[#F1F5F9] lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`flex min-h-[42px] w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F1F38]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#2563EB]' : 'text-[#64748B]'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#E2E8F0] px-5 py-4 text-xs text-[#64748B]">
          <div className="flex items-center justify-between py-1">
            <span>Documents</span>
            <span className="font-mono font-medium tabular-nums text-[#0F1F38]">
              {documentCount}
            </span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span>Indexed chunks</span>
            <span className="font-mono font-medium tabular-nums text-[#0F1F38]">
              {chunkCount}
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}
