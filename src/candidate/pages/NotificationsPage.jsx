import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Briefcase,
  CalendarClock,
  Check,
  CheckCheck,
  FileCheck2,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCandidateAuth } from '../context/CandidateAuthContext';

const CATEGORIES = ['All', 'Jobs', 'Applications', 'Interviews', 'System', 'Updates'];

function getCategoryStyle(category = 'System') {
  switch (category) {
    case 'Jobs':
      return {
        bg: '#EFF6FF',
        color: '#2563EB',
        badgeBg: '#DBEAFE',
        badgeText: '#1E40AF',
        icon: <Briefcase size={17} strokeWidth={2} />,
      };
    case 'Applications':
      return {
        bg: '#F3E8FF',
        color: '#7C3AED',
        badgeBg: '#EDE9FE',
        badgeText: '#5B21B6',
        icon: <FileCheck2 size={17} strokeWidth={2} />,
      };
    case 'Interviews':
      return {
        bg: '#ECFDF5',
        color: '#059669',
        badgeBg: '#D1FAE5',
        badgeText: '#065F46',
        icon: <CalendarClock size={17} strokeWidth={2} />,
      };
    case 'Updates':
      return {
        bg: '#EEF2FF',
        color: '#4F46E5',
        badgeBg: '#E0E7FF',
        badgeText: '#3730A3',
        icon: <Sparkles size={17} strokeWidth={2} />,
      };
    case 'System':
    default:
      return {
        bg: '#FEF3C7',
        color: '#D97706',
        badgeBg: '#FDE68A',
        badgeText: '#92400E',
        icon: <ShieldAlert size={17} strokeWidth={2} />,
      };
  }
}

function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function resolveDestination(n) {
  const cat = n.category || '';
  const type = String(n.notification_type || '').toLowerCase();
  if (cat === 'Jobs' || type.includes('job')) return '/candidate/jobs';
  if (cat === 'Applications' || type.includes('app')) return '/candidate/applications';
  if (cat === 'Interviews' || type.includes('interview')) return '/candidate/interviews';
  if (type.includes('resume') || type.includes('ats')) return '/candidate/resume';
  if (cat === 'System') return '/candidate/settings';
  return '/candidate/dashboard';
}

export default function NotificationsPage() {
  const { apiFetch } = useCandidateAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [categoryCounts, setCategoryCounts] = useState({
    All: 0,
    Jobs: 0,
    Applications: 0,
    Interviews: 0,
    System: 0,
    Updates: 0,
  });
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const abortRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const syncBellBadge = (count) => {
    window.dispatchEvent(new CustomEvent('jobnest:notifications-updated', { detail: { unreadCount: count } }));
  };

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const fetchNotifications = useCallback(
    async ({ targetPage = 1, append = false, silent = false } = {}) => {
      if (!silent && abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      if (!silent) abortRef.current = controller;

      if (!silent) {
        if (append) setLoadingMore(true);
        else setLoading(true);
      }
      setError('');
      try {
        const params = new URLSearchParams({
          category: activeCategory,
          page: String(targetPage),
          limit: '15',
        });
        if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
        const data = await apiFetch(`/api/candidate/notifications?${params.toString()}`, {
          signal: controller.signal,
        });
        const incoming = Array.isArray(data.notifications) ? data.notifications : [];
        setNotifications((prev) => {
          if (!append) return incoming;
          const seen = new Set(prev.map((item) => item.notification_id));
          const unique = incoming.filter((item) => !seen.has(item.notification_id));
          return [...prev, ...unique];
        });
        if (data.categoryCounts) setCategoryCounts(data.categoryCounts);
        const nextUnread = Number(data.unreadCount ?? 0);
        setUnreadCount(nextUnread);
        syncBellBadge(nextUnread);
        setHasMore(Boolean(data.hasMore));
        setPage(targetPage);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        if (!silent) setError(err?.message || 'Failed to load notifications.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [apiFetch, activeCategory, debouncedSearch]
  );

  useEffect(() => {
    fetchNotifications({ targetPage: 1, append: false });
  }, [fetchNotifications]);

  // Real-time polling every 15s
  useEffect(() => {
    const id = setInterval(() => {
      fetchNotifications({ targetPage: 1, append: false, silent: true });
    }, 15000);
    return () => clearInterval(id);
  }, [fetchNotifications]);

  const handleMarkAsRead = async (notif, e) => {
    if (e) e.stopPropagation();
    if (notif.is_read) return;
    try {
      const data = await apiFetch(`/api/candidate/notifications/${encodeURIComponent(notif.notification_id)}/read`, {
        method: 'POST',
      });
      setNotifications((prev) =>
        prev.map((n) => (n.notification_id === notif.notification_id ? { ...n, is_read: true, read: true } : n))
      );
      const nextUnread = Number(data.unreadCount ?? Math.max(0, unreadCount - 1));
      setUnreadCount(nextUnread);
      syncBellBadge(nextUnread);
    } catch (err) {
      showToast(err?.message || 'Could not mark notification as read.');
    }
  };

  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0) return;
    try {
      await apiFetch('/api/candidate/notifications/read', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true, read: true })));
      setUnreadCount(0);
      syncBellBadge(0);
      showToast('All notifications marked as read.');
    } catch (err) {
      showToast(err?.message || 'Failed to mark all as read.');
    }
  };

  const handleDelete = async (notif, e) => {
    if (e) e.stopPropagation();
    try {
      const data = await apiFetch(`/api/candidate/notifications/${encodeURIComponent(notif.notification_id)}`, {
        method: 'DELETE',
      });
      setNotifications((prev) => prev.filter((n) => n.notification_id !== notif.notification_id));
      setCategoryCounts((prev) => ({
        ...prev,
        All: Math.max(0, (prev.All || 1) - 1),
        [notif.category]: Math.max(0, (prev[notif.category] || 1) - 1),
      }));
      const nextUnread = Number(data.unreadCount ?? (notif.is_read ? unreadCount : Math.max(0, unreadCount - 1)));
      setUnreadCount(nextUnread);
      syncBellBadge(nextUnread);
      showToast('Notification deleted.');
    } catch (err) {
      showToast(err?.message || 'Failed to delete notification.');
    }
  };

  const handleCardClick = async (notif) => {
    if (!notif.is_read) {
      await handleMarkAsRead(notif);
    }
    navigate(resolveDestination(notif));
  };

  return (
    <div
      className="cp-card"
      style={{
        borderRadius: 22,
        padding: '24px 26px',
        background: '#FFFFFF',
        border: '1px solid rgba(15, 23, 42, 0.08)',
        boxShadow: '0 6px 24px rgba(15, 23, 42, 0.04)',
      }}
    >
      {toast && (
        <div
          role="status"
          style={{
            marginBottom: 14,
            padding: '10px 14px',
            borderRadius: 10,
            background: '#F3E8FF',
            color: '#5B21B6',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {toast}
        </div>
      )}

      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 16,
          marginBottom: 20,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: 'linear-gradient(135deg, #6D28D9 0%, #7C3AED 100%)',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 4px 12px rgba(109, 40, 217, 0.24)',
            }}
          >
            <Bell size={20} strokeWidth={2.1} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: 20, fontWeight: 700, color: '#0F172A', margin: 0, letterSpacing: '-0.015em' }}>
                Notifications
              </h1>
              {unreadCount > 0 && (
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    padding: '2px 10px',
                    borderRadius: 999,
                    background: '#F3E8FF',
                    color: '#6D28D9',
                    border: '1px solid #E9D5FF',
                  }}
                >
                  {unreadCount} unread
                </span>
              )}
            </div>
            <p style={{ fontSize: 13, color: '#64748B', margin: '3px 0 0', fontWeight: 500 }}>
              Stay updated with the latest job opportunities and activity.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleMarkAllAsRead}
          disabled={unreadCount === 0}
          className="cp-btn cp-btn-secondary cp-btn-sm"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            borderRadius: 10,
            padding: '8px 14px',
            fontWeight: 600,
            opacity: unreadCount === 0 ? 0.55 : 1,
            cursor: unreadCount === 0 ? 'not-allowed' : 'pointer',
          }}
        >
          <CheckCheck size={15} />
          <span>Mark all as read</span>
        </button>
      </div>

      {/* Category Filter Pills + Search */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            const count = categoryCounts[cat] ?? 0;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 13px',
                  borderRadius: 999,
                  border: active ? '1px solid #6D28D9' : '1px solid #E2E8F0',
                  background: active ? '#6D28D9' : '#F8FAFC',
                  color: active ? '#FFFFFF' : '#475569',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.16s ease',
                }}
              >
                <span>{cat}</span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: active ? 'rgba(255,255,255,0.2)' : '#E2E8F0',
                    color: active ? '#FFFFFF' : '#475569',
                  }}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ position: 'relative', minWidth: 230, flex: '1 1 230px', maxWidth: 320 }}>
          <Search
            size={15}
            style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }}
          />
          <input
            type="text"
            className="cp-input"
            placeholder="Search notifications..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: 34, paddingRight: searchQuery ? 30 : 12, borderRadius: 10, height: 38, fontSize: 13.5 }}
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              style={{
                position: 'absolute',
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: '#64748B',
                cursor: 'pointer',
                display: 'flex',
                padding: 2,
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              style={{
                height: 78,
                borderRadius: 14,
                background: 'linear-gradient(90deg, #F1F5F9 25%, #F8FAFC 50%, #F1F5F9 75%)',
                border: '1px solid #E2E8F0',
              }}
            />
          ))}
        </div>
      ) : error ? (
        <div
          style={{
            padding: '28px 20px',
            textAlign: 'center',
            borderRadius: 16,
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#991B1B',
          }}
        >
          <p style={{ margin: '0 0 12px', fontWeight: 600, fontSize: 14 }}>{error}</p>
          <button
            type="button"
            className="cp-btn cp-btn-secondary cp-btn-sm"
            onClick={() => fetchNotifications({ targetPage: 1, append: false })}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={14} />
            <span>Retry</span>
          </button>
        </div>
      ) : notifications.length === 0 ? (
        <div
          style={{
            padding: '44px 20px',
            textAlign: 'center',
            borderRadius: 16,
            background: '#F8FAFC',
            border: '1px dashed #CBD5E1',
          }}
        >
          <div
            style={{
              width: 48,
              height: 48,
              margin: '0 auto 12px',
              borderRadius: 14,
              background: '#F3E8FF',
              color: '#7C3AED',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Bell size={22} />
          </div>
          <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0F172A', margin: '0 0 6px' }}>
            {searchQuery || activeCategory !== 'All' ? 'No matching notifications' : 'You are all caught up'}
          </h3>
          <p style={{ fontSize: 13.5, color: '#64748B', margin: 0 }}>
            {searchQuery || activeCategory !== 'All'
              ? 'Try clearing your search or switching to another category.'
              : 'New job matches, application updates, and interview reminders will appear here.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {notifications.map((n) => {
            const catStyle = getCategoryStyle(n.category);
            const isUnread = !n.is_read;
            return (
              <div
                key={n.notification_id}
                role="button"
                tabIndex={0}
                onClick={() => handleCardClick(n)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCardClick(n);
                  }
                }}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 14,
                  padding: '15px 18px',
                  borderRadius: 16,
                  background: isUnread ? '#FAF5FF' : '#FFFFFF',
                  border: isUnread ? '1px solid rgba(124, 58, 237, 0.24)' : '1px solid #E2E8F0',
                  cursor: 'pointer',
                  transition: 'transform 0.14s ease, box-shadow 0.14s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow = '0 4px 14px rgba(15, 23, 42, 0.05)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 13, flex: '1 1 260px', minWidth: 0 }}>
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      background: catStyle.bg,
                      color: catStyle.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {catStyle.icon}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                      {isUnread && (
                        <span
                          aria-label="Unread"
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: '#7C3AED',
                            flexShrink: 0,
                          }}
                        />
                      )}
                      <span style={{ fontSize: 14.5, fontWeight: 700, color: '#0F172A' }}>{n.title}</span>
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: catStyle.badgeBg,
                          color: catStyle.badgeText,
                        }}
                      >
                        {n.category}
                      </span>
                    </div>
                    <p style={{ fontSize: 13.5, color: '#475569', margin: '0 0 6px', lineHeight: 1.45 }}>{n.message}</p>
                    <span style={{ fontSize: 12, color: '#94A3B8', fontWeight: 500 }}>
                      {formatDateTime(n.created_at)}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {isUnread && (
                    <button
                      type="button"
                      title="Mark as read"
                      aria-label="Mark as read"
                      onClick={(e) => handleMarkAsRead(n, e)}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        border: '1px solid #E2E8F0',
                        background: '#FFFFFF',
                        color: '#6D28D9',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Check size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    title="Delete notification"
                    aria-label="Delete notification"
                    onClick={(e) => handleDelete(n, e)}
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      border: '1px solid #E2E8F0',
                      background: '#FFFFFF',
                      color: '#64748B',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}

          {hasMore && (
            <div style={{ textAlign: 'center', paddingTop: 8 }}>
              <button
                type="button"
                disabled={loadingMore}
                className="cp-btn cp-btn-secondary cp-btn-sm"
                onClick={() => fetchNotifications({ targetPage: page + 1, append: true })}
              >
                {loadingMore ? 'Loading...' : 'Load more notifications'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
