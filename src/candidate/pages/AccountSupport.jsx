import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  User,
  Mail,
  Sparkles,
  LogOut,
  Lock,
  LifeBuoy,
  MessageSquarePlus,
  Ticket,
  Send,
} from 'lucide-react';
import { useCandidateAuth } from '../context/CandidateAuthContext';

export default function AccountSupport() {
  const { candidate, logout, apiFetch } = useCandidateAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('account');
  const [tickets, setTickets] = useState([]);
  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'General', description: '' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    apiFetch('/api/candidate/support/tickets').then((d) => setTickets(d.tickets || []));
  }, [apiFetch]);

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/candidate/account/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      setFeedback({ type: 'success', text: res.message });
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/candidate/support/tickets', {
        method: 'POST',
        body: JSON.stringify(ticketForm),
      });
      setTickets([res.ticket, ...tickets]);
      setTicketForm({ subject: '', category: 'General', description: '' });
      setFeedback({ type: 'success', text: 'Support ticket submitted.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <div
      className="cp-card"
      style={{
        borderRadius: 22,
        padding: '26px 28px',
        background: 'linear-gradient(180deg, #FFFFFF 0%, #FAFBFD 100%)',
        border: '1px solid rgba(15, 23, 42, 0.08)',
        boxShadow: '0 6px 24px rgba(15, 23, 42, 0.04)',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 22 }}>
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            background: 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: '0 4px 12px rgba(79, 70, 229, 0.24)',
          }}
        >
          <ShieldCheck size={20} strokeWidth={2.1} />
        </div>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: '#0F172A', margin: 0, letterSpacing: '-0.015em' }}>
            Account &amp; Support
          </h1>
          <p style={{ fontSize: 13, color: '#64748B', margin: '3px 0 0', fontWeight: 500 }}>
            Manage your account security, active session, and support requests.
          </p>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div
        style={{
          display: 'inline-flex',
          flexWrap: 'wrap',
          gap: 6,
          padding: 5,
          borderRadius: 14,
          background: '#F1F5F9',
          border: '1px solid #E2E8F0',
          marginBottom: 22,
        }}
      >
        <button
          type="button"
          onClick={() => setTab('account')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 16px',
            borderRadius: 10,
            border: 'none',
            fontSize: 13.5,
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.18s ease',
            background: tab === 'account' ? '#FFFFFF' : 'transparent',
            color: tab === 'account' ? '#4F46E5' : '#475569',
            boxShadow: tab === 'account' ? '0 2px 8px rgba(15, 23, 42, 0.06)' : 'none',
          }}
        >
          <User size={15} />
          <span>Account &amp; Security</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('support')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 16px',
            borderRadius: 10,
            border: 'none',
            fontSize: 13.5,
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'all 0.18s ease',
            background: tab === 'support' ? '#FFFFFF' : 'transparent',
            color: tab === 'support' ? '#4F46E5' : '#475569',
            boxShadow: tab === 'support' ? '0 2px 8px rgba(15, 23, 42, 0.06)' : 'none',
          }}
        >
          <LifeBuoy size={15} />
          <span>Help &amp; Support Tickets</span>
          {tickets.length > 0 && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '1px 7px',
                borderRadius: 999,
                background: tab === 'support' ? '#EEF2FF' : '#E2E8F0',
                color: tab === 'support' ? '#4F46E5' : '#475569',
              }}
            >
              {tickets.length}
            </span>
          )}
        </button>
      </div>

      {feedback.text && (
        <div
          className={`cp-alert ${feedback.type === 'success' ? 'cp-alert-success' : 'cp-alert-error'}`}
          style={{ borderRadius: 12, marginBottom: 18 }}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {tab === 'account' && (
        <div className="cp-grid-2" style={{ gap: 20, alignItems: 'stretch' }}>
          {/* Account Information Card */}
          <div
            style={{
              padding: 24,
              background: 'linear-gradient(160deg, #FFFFFF 0%, #F6F8FF 100%)',
              border: '1px solid rgba(99, 102, 241, 0.16)',
              borderRadius: 20,
              boxShadow: '0 4px 16px rgba(15, 23, 42, 0.03)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 18,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 18 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: '#EEF2FF',
                    color: '#4F46E5',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <User size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0F172A', margin: 0 }}>Account Information</h3>
                  <p style={{ fontSize: 12.5, color: '#64748B', margin: '2px 0 0' }}>
                    Manage your signed-in account details and session.
                  </p>
                </div>
              </div>

              <div
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: 14,
                  padding: '4px 14px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 0',
                    borderBottom: '1px solid #F1F5F9',
                    fontSize: 13.5,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#64748B', fontWeight: 500 }}>
                    <Mail size={14} style={{ color: '#94A3B8' }} />
                    Email
                  </span>
                  <span style={{ color: '#0F172A', fontWeight: 600, wordBreak: 'break-all' }}>{candidate?.email}</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 0',
                    fontSize: 13.5,
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#64748B', fontWeight: 500 }}>
                    <Sparkles size={14} style={{ color: '#94A3B8' }} />
                    Plan
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      padding: '3px 11px',
                      borderRadius: 999,
                      background: '#F3E8FF',
                      color: '#6B21A8',
                      border: '1px solid #E9D5FF',
                    }}
                  >
                    {candidate?.subscription?.plan || 'Free'}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ paddingTop: 4 }}>
              <button
                type="button"
                className="cp-btn cp-btn-danger"
                onClick={() => {
                  logout();
                  navigate('/candidate/login', { replace: true });
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  borderRadius: 11,
                  padding: '9px 18px',
                  fontWeight: 600,
                  fontSize: 13.5,
                }}
              >
                <LogOut size={15} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {/* Change Password Card */}
          <form
            onSubmit={handlePasswordChange}
            style={{
              padding: 24,
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: 20,
              boxShadow: '0 4px 16px rgba(15, 23, 42, 0.03)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 18 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: '#EFF6FF',
                    color: '#2563EB',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Lock size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0F172A', margin: 0 }}>Change Password</h3>
                  <p style={{ fontSize: 12.5, color: '#64748B', margin: '2px 0 0' }}>
                    Use a strong password to keep your account secure.
                  </p>
                </div>
              </div>

              <div className="cp-form-group" style={{ marginBottom: 14 }}>
                <label className="cp-label" style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                  Current Password
                </label>
                <input
                  type="password"
                  className="cp-input"
                  placeholder="Enter current password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  style={{ borderRadius: 11 }}
                />
              </div>
              <div className="cp-form-group" style={{ marginBottom: 18 }}>
                <label className="cp-label" style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                  New Password
                </label>
                <input
                  type="password"
                  className="cp-input"
                  placeholder="Enter new password"
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  style={{ borderRadius: 11 }}
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                className="cp-btn cp-btn-primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  borderRadius: 11,
                  padding: '10px 20px',
                  fontWeight: 600,
                  fontSize: 13.5,
                  background: 'linear-gradient(135deg, #4F46E5 0%, #6D28D9 100%)',
                  border: 'none',
                  boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)',
                }}
              >
                <ShieldCheck size={15} />
                <span>Update Password</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === 'support' && (
        <div className="cp-grid-2" style={{ gap: 20, alignItems: 'start' }}>
          <form
            onSubmit={handleCreateTicket}
            style={{
              padding: 24,
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              borderRadius: 20,
              boxShadow: '0 4px 16px rgba(15, 23, 42, 0.03)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 18 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: '#EEF2FF',
                  color: '#4F46E5',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <MessageSquarePlus size={18} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0F172A', margin: 0 }}>Raise a Support Ticket</h3>
                <p style={{ fontSize: 12.5, color: '#64748B', margin: '2px 0 0' }}>
                  Describe your issue and our team will respond shortly.
                </p>
              </div>
            </div>

            <div className="cp-form-group" style={{ marginBottom: 14 }}>
              <label className="cp-label" style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                Subject
              </label>
              <input
                className="cp-input"
                placeholder="Brief summary of your issue"
                value={ticketForm.subject}
                onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                style={{ borderRadius: 11 }}
              />
            </div>
            <div className="cp-form-group" style={{ marginBottom: 18 }}>
              <label className="cp-label" style={{ fontSize: 13, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                Description
              </label>
              <textarea
                className="cp-textarea"
                rows={4}
                placeholder="Provide details so we can help faster..."
                value={ticketForm.description}
                onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
                style={{ borderRadius: 11 }}
              />
            </div>
            <button
              type="submit"
              className="cp-btn cp-btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                borderRadius: 11,
                padding: '10px 20px',
                fontWeight: 600,
                fontSize: 13.5,
                background: 'linear-gradient(135deg, #4F46E5 0%, #6D28D9 100%)',
                border: 'none',
                boxShadow: '0 4px 12px rgba(79, 70, 229, 0.25)',
              }}
            >
              <Send size={14} />
              <span>Submit Ticket</span>
            </button>
          </form>

          <div
            style={{
              padding: 24,
              background: 'linear-gradient(160deg, #FFFFFF 0%, #F8FAFC 100%)',
              border: '1px solid #E2E8F0',
              borderRadius: 20,
              boxShadow: '0 4px 16px rgba(15, 23, 42, 0.03)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 18 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: '#F1F5F9',
                  color: '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Ticket size={18} />
              </div>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: '#0F172A', margin: 0 }}>Your Tickets</h3>
                <p style={{ fontSize: 12.5, color: '#64748B', margin: '2px 0 0' }}>
                  Track the status of your submitted requests.
                </p>
              </div>
            </div>

            {tickets.length === 0 ? (
              <div
                style={{
                  padding: '28px 16px',
                  textAlign: 'center',
                  background: '#FFFFFF',
                  border: '1px dashed #CBD5E1',
                  borderRadius: 14,
                  fontSize: 13.5,
                  color: '#64748B',
                }}
              >
                No support tickets raised yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {tickets.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      padding: '12px 14px',
                      background: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: 12,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 14, color: '#0F172A' }}>{t.subject}</div>
                      <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{t.id}</div>
                    </div>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        padding: '3px 10px',
                        borderRadius: 999,
                        background: '#EEF2FF',
                        color: '#4F46E5',
                        flexShrink: 0,
                      }}
                    >
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
