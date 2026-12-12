import { FC, ReactNode, useState } from "react";
import { Menu, Moon, Sun } from "lucide-react";
import AppHead from "../common/AppHead";
import Slidebar from "../backend/Slidebar";
import useDashboardTheme from "../../hooks/useDashboardTheme";

interface Props {
  children: ReactNode;
  title?: string;
}

const AdminLayout: FC<Props> = ({ title, children }): JSX.Element => {
  const [showSidebar, setShowSidebar] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const { isDark, mounted, toggleTheme } = useDashboardTheme();

  return (
    <>
      <AppHead title={title} />
      <div className="dashboard-shell flex min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
        {/* Mobile backdrop */}
        {showSidebar && (
          <div
            onClick={() => setShowSidebar(false)}
            className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] sm:hidden"
          />
        )}

        <Slidebar
          showSidebar={showSidebar}
          setShowSidebar={setShowSidebar}
          collapsed={collapsed}
          setCollapsed={setCollapsed}
          isDark={mounted ? isDark : false}
          toggleTheme={toggleTheme}
        />

        {/* Main content: ml-60 khi mở rộng, ml-16 khi thu gọn */}
        <div
          className={`
            ml-0 flex-grow min-w-0 bg-slate-100 dark:bg-slate-950 min-h-screen
            transition-all duration-300
            ${collapsed ? "sm:ml-16" : "sm:ml-60"}
          `}
        >
          {/* Mobile top bar */}
          <div className="sm:hidden sticky top-0 z-20 flex items-center justify-between px-4 h-14 bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowSidebar(true)}
              className="p-2 rounded-lg text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
              title="Mở menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="text-sm font-semibold text-gray-800 dark:text-slate-100 truncate px-2">
              {title || "Dashboard"}
            </span>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg text-gray-600 dark:text-amber-300 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
              title={isDark ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối"}
              aria-label="Chuyển đổi giao diện sáng tối"
            >
              {mounted && isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>

          <main className="dashboard-main bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 min-h-screen transition-colors duration-200">
            {children}
          </main>
        </div>
      </div>
    </>
  );
};

export default AdminLayout;
