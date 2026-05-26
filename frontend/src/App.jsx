import React, { useState, useEffect } from 'react';
import { 
  ClipboardList, 
  Plus, 
  Clock, 
  AlertTriangle, 
  Trash2, 
  CheckCircle, 
  X, 
  ArrowRight, 
  ArrowLeft,
  SlidersHorizontal,
  Mail,
  FileText,
  User,
  Filter,
  RefreshCw
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

const STATUS_LABELS = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed'
};

const STATUS_COLUMNS = ['open', 'in_progress', 'resolved', 'closed'];

function App() {
  // State
  const [tickets, setTickets] = useState([]);
  const [stats, setStats] = useState({
    statusCounts: { open: 0, in_progress: 0, resolved: 0, closed: 0 },
    priorityCounts: { low: 0, medium: 0, high: 0, urgent: 0 },
    breachedOpenCount: 0
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Sidebar / Form State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formData, setFormData] = useState({
    subject: '',
    description: '',
    customerEmail: '',
    priority: 'low'
  });
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Filters State
  const [filterPriority, setFilterPriority] = useState('');
  const [filterBreachedOnly, setFilterBreachedOnly] = useState(false);

  // Drag & Drop State
  const [dragOverColumn, setDragOverColumn] = useState(null);

  // Toast Alerts (Visual errors)
  const [toasts, setToasts] = useState([]);

  // Live Timer Ticker State (Trigger re-renders for ages every 10s)
  const [ticker, setTicker] = useState(0);

  // Add Toast Notification Helper
  const showToast = (message) => {
    const id = Date.now() + Math.random().toString(36).substr(2, 9);
    setToasts((prev) => [...prev, { id, message }]);
    
    // Auto-remove toast after 4 seconds
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  // Fetch Tickets & Stats
  const fetchData = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      // Build dynamic combined query string
      const params = new URLSearchParams();
      if (filterPriority) params.append('priority', filterPriority);
      if (filterBreachedOnly) params.append('breached', 'true');
      
      // Fetch Tickets
      const ticketsRes = await fetch(`${API_BASE}/tickets?${params.toString()}`);
      if (!ticketsRes.ok) throw new Error('Failed to fetch tickets');
      const ticketsData = await ticketsRes.json();
      setTickets(ticketsData);

      // Fetch Stats
      const statsRes = await fetch(`${API_BASE}/tickets/stats`);
      if (!statsRes.ok) throw new Error('Failed to fetch stats');
      const statsData = await statsRes.json();
      setStats(statsData);

      setError(null);
    } catch (err) {
      console.error('Error fetching data:', err);
      setError('Connection to DeskFlow server failed. Please check backend status.');
      showToast('Could not sync with the server. Is it running?');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  // Initial load & trigger on filters change
  useEffect(() => {
    fetchData(true);
  }, [filterPriority, filterBreachedOnly]);

  // Dynamic Ticker for Live Age increments (re-renders local time difference every 10s)
  useEffect(() => {
    const timer = setInterval(() => {
      setTicker((prev) => prev + 1);
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // Live Ticket Age Calculator
  const getLiveAgeMinutes = (ticket) => {
    const start = new Date(ticket.createdAt);
    const end = ticket.resolvedAt ? new Date(ticket.resolvedAt) : new Date();
    const diffMs = end.getTime() - start.getTime();
    return Math.max(0, Math.floor(diffMs / 60000));
  };

  // Format ageMinutes into readable format (e.g., '3h 12m', '5d 2h')
  const formatAge = (minutes) => {
    if (minutes < 1) return 'Just now';
    const days = Math.floor(minutes / (24 * 60));
    const hours = Math.floor((minutes % (24 * 60)) / 60);
    const mins = minutes % 60;
    
    let parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
    return parts.join(' ');
  };

  // SLA breach target calculator (client side check for live display)
  const isLiveSlaBreached = (ticket) => {
    const age = getLiveAgeMinutes(ticket);
    let targetMinutes = 72 * 60; // low: 72 hours
    switch (ticket.priority) {
      case 'urgent': targetMinutes = 60; break;     // 1 hr
      case 'high': targetMinutes = 240; break;      // 4 hr
      case 'medium': targetMinutes = 1440; break;   // 24 hr
    }
    return age > targetMinutes;
  };

  // Status transitions patch handler
  const handleTransition = async (ticketId, nextStatus) => {
    try {
      const res = await fetch(`${API_BASE}/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });

      const data = await res.json();

      if (!res.ok) {
        // Transition rules failure
        showToast(data.error || 'Invalid transition');
        return false;
      }

      // Live state update: swap updated ticket, refresh stats
      setTickets((prev) => prev.map((t) => (t._id === ticketId ? data : t)));
      
      // Quick fetch of stats to sync top dashboard
      const statsRes = await fetch(`${API_BASE}/tickets/stats`);
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }
      return true;
    } catch (err) {
      console.error('Transition error:', err);
      showToast('Server connection lost during status update.');
      return false;
    }
  };

  // Delete ticket handler
  const handleDelete = async (ticketId) => {
    if (!window.confirm('Are you sure you want to delete this ticket?')) return;
    try {
      const res = await fetch(`${API_BASE}/tickets/${ticketId}`, {
        method: 'DELETE'
      });

      if (!res.ok) throw new Error('Failed to delete');

      // Update state
      setTickets((prev) => prev.filter((t) => t._id !== ticketId));
      
      // Update stats
      const statsRes = await fetch(`${API_BASE}/tickets/stats`);
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to delete ticket.');
    }
  };

  // Inline validation for ticket creation
  const validateForm = () => {
    const errors = {};
    if (!formData.subject.trim()) {
      errors.subject = 'Subject is required';
    }
    if (!formData.description.trim()) {
      errors.description = 'Description is required';
    }
    
    // Email regex validation
    const emailRegex = /^\S+@\S+\.\S+$/;
    if (!formData.customerEmail.trim()) {
      errors.customerEmail = 'Customer email is required';
    } else if (!emailRegex.test(formData.customerEmail)) {
      errors.customerEmail = 'Please enter a valid email format (e.g. user@domain.com)';
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Handle ticket submission
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      const data = await res.json();

      if (!res.ok) {
        // Model validation errors from API
        showToast(data.error || 'Failed to submit ticket');
        return;
      }

      // Success: add new ticket to board, update stats, close form
      setTickets((prev) => [data, ...prev]);
      
      // Fetch fresh stats
      const statsRes = await fetch(`${API_BASE}/tickets/stats`);
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }

      // Reset
      setFormData({
        subject: '',
        description: '',
        customerEmail: '',
        priority: 'low'
      });
      setIsFormOpen(false);
    } catch (err) {
      console.error(err);
      showToast('Could not submit ticket due to connection issues.');
    } finally {
      setSubmitting(false);
    }
  };

  // HTML5 Drag and Drop Handlers
  const handleDragStart = (e, ticket) => {
    e.dataTransfer.setData('text/plain', ticket._id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, columnStatus) => {
    e.preventDefault();
    setDragOverColumn(columnStatus);
  };

  const handleDragLeave = () => {
    setDragOverColumn(null);
  };

  const handleDrop = async (e, columnStatus) => {
    e.preventDefault();
    setDragOverColumn(null);
    const ticketId = e.dataTransfer.getData('text/plain');
    if (!ticketId) return;

    const ticket = tickets.find((t) => t._id === ticketId);
    if (!ticket) return;

    if (ticket.status === columnStatus) return; // Drop on same column is no-op

    // Attempt transition, invalid moves trigger snapback via showToast inside handleTransition
    await handleTransition(ticketId, columnStatus);
  };

  return (
    <div className="app-container">
      {/* Toast Overlay */}
      <div className="toast-container">
        {toasts.map((toast) => (
          <div key={toast.id} className="toast">
            <AlertTriangle />
            <span>{toast.message}</span>
          </div>
        ))}
      </div>

      {/* Loading overlay */}
      {loading && (
        <div className="loading-overlay">
          <div className="spinner"></div>
          <p style={{ fontWeight: 600 }}>Loading triage board...</p>
        </div>
      )}

      {/* Header */}
      <header className="app-header">
        <div className="brand-section">
          <div className="brand-logo">
            <ClipboardList />
          </div>
          <div className="brand-title-wrap">
            <h1 className="brand-name">DeskFlow</h1>
            <span className="brand-subtitle">Support Ticket Triage Board</span>
          </div>
        </div>

        <div className="header-actions">
          <button className="toggle-button" onClick={() => fetchData(true)} title="Sync database">
            <RefreshCw size={16} />
            Sync
          </button>
          <button className="btn-primary" onClick={() => setIsFormOpen(true)}>
            <Plus size={18} />
            Create Ticket
          </button>
        </div>
      </header>

      {/* Stats Dashboard Strip */}
      <section className="stats-strip">
        <div className="stat-card open-stats">
          <span className="stat-label">Open Tickets</span>
          <span className="stat-value">{stats.statusCounts.open || 0}</span>
        </div>
        <div className="stat-card progress-stats">
          <span className="stat-label">In Progress</span>
          <span className="stat-value">{stats.statusCounts.in_progress || 0}</span>
        </div>
        <div className="stat-card resolved-stats">
          <span className="stat-label">Resolved</span>
          <span className="stat-value">{stats.statusCounts.resolved || 0}</span>
        </div>
        <div className="stat-card closed-stats">
          <span className="stat-label">Closed</span>
          <span className="stat-value">{stats.statusCounts.closed || 0}</span>
        </div>
        <div className="stat-card sla-stats">
          <span className="stat-label">SLA Breached (Open)</span>
          <span className="stat-value" style={{ color: '#f87171' }}>
            {stats.breachedOpenCount || 0}
          </span>
        </div>
      </section>

      {/* Filters Toolbar */}
      <section className="controls-bar">
        <div className="filter-group">
          <SlidersHorizontal size={16} style={{ color: '#9ca3af' }} />
          <span className="filter-label">Filter Board:</span>
          
          <select 
            className="filter-select" 
            value={filterPriority} 
            onChange={(e) => setFilterPriority(e.target.value)}
          >
            <option value="">All Priorities</option>
            <option value="urgent">Urgent (1h)</option>
            <option value="high">High (4h)</option>
            <option value="medium">Medium (24h)</option>
            <option value="low">Low (72h)</option>
          </select>

          <button 
            className={`toggle-button ${filterBreachedOnly ? 'active' : ''}`}
            onClick={() => setFilterBreachedOnly(!filterBreachedOnly)}
          >
            <AlertTriangle size={15} />
            SLA Breached Only
          </button>
        </div>

        {error && (
          <div style={{ color: '#f87171', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
            <AlertTriangle size={16} />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Board Columns Grid */}
      <main className="triage-board">
        {STATUS_COLUMNS.map((colStatus) => {
          const colTickets = tickets.filter((t) => t.status === colStatus);
          const isOver = dragOverColumn === colStatus;

          return (
            <div 
              key={colStatus} 
              className={`board-column ${colStatus}-col ${isOver ? 'drag-over' : ''}`}
              onDragOver={(e) => handleDragOver(e, colStatus)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, colStatus)}
            >
              <div className="column-header">
                <div className="column-title-area">
                  <span className="column-dot"></span>
                  <h3 className="column-title">{STATUS_LABELS[colStatus]}</h3>
                </div>
                <span className="column-count">{colTickets.length}</span>
              </div>

              <div className="column-cards-container">
                {colTickets.length === 0 ? (
                  <div className="empty-col-message">
                    <ClipboardList />
                    <span>No tickets in {STATUS_LABELS[colStatus]}</span>
                  </div>
                ) : (
                  colTickets.map((ticket) => {
                    const liveAge = getLiveAgeMinutes(ticket);
                    const isBreached = isLiveSlaBreached(ticket);
                    
                    return (
                      <div 
                        key={ticket._id} 
                        className={`ticket-card ${isBreached ? 'breached' : ''}`}
                        draggable
                        onDragStart={(e) => handleDragStart(e, ticket)}
                      >
                        <div className="ticket-header">
                          <span className="ticket-subject">{ticket.subject}</span>
                          <span className={`priority-badge ${ticket.priority}`}>
                            {ticket.priority}
                          </span>
                        </div>

                        <p className="ticket-desc">{ticket.description}</p>
                        
                        <span className="customer-email">{ticket.customerEmail}</span>

                        <div className="ticket-meta">
                          <div className="ticket-time-indicator" title="Age of ticket">
                            <Clock />
                            <span>{formatAge(liveAge)}</span>
                          </div>

                          {isBreached && (
                            <div className="sla-alert-indicator" title="SLA target breached">
                              <AlertTriangle />
                              <span>SLA Breach</span>
                            </div>
                          )}
                        </div>

                        {/* Inline controls based on transition rules */}
                        <div className="card-actions">
                          <button 
                            className="action-btn delete-btn" 
                            onClick={() => handleDelete(ticket._id)}
                            title="Delete Ticket"
                          >
                            <Trash2 size={13} />
                          </button>

                          {/* Transitions Open -> In Progress */}
                          {ticket.status === 'open' && (
                            <button 
                              className="action-btn"
                              onClick={() => handleTransition(ticket._id, 'in_progress')}
                            >
                              Work
                              <ArrowRight size={13} />
                            </button>
                          )}

                          {/* Transitions In Progress -> Open or Resolved */}
                          {ticket.status === 'in_progress' && (
                            <>
                              <button 
                                className="action-btn"
                                onClick={() => handleTransition(ticket._id, 'open')}
                              >
                                <ArrowLeft size={13} />
                                Open
                              </button>
                              <button 
                                className="action-btn"
                                onClick={() => handleTransition(ticket._id, 'resolved')}
                                style={{ borderColor: 'rgba(52, 211, 153, 0.25)', color: '#34d399' }}
                              >
                                Resolve
                                <CheckCircle size={13} />
                              </button>
                            </>
                          )}

                          {/* Transitions Resolved -> In Progress or Closed */}
                          {ticket.status === 'resolved' && (
                            <>
                              <button 
                                className="action-btn"
                                onClick={() => handleTransition(ticket._id, 'in_progress')}
                              >
                                <ArrowLeft size={13} />
                                Work
                              </button>
                              <button 
                                className="action-btn"
                                onClick={() => handleTransition(ticket._id, 'closed')}
                                style={{ borderColor: 'rgba(156, 163, 175, 0.25)', color: '#d1d5db' }}
                              >
                                Close
                                <ArrowRight size={13} />
                              </button>
                            </>
                          )}

                          {/* Transitions Closed -> Resolved */}
                          {ticket.status === 'closed' && (
                            <button 
                              className="action-btn"
                              onClick={() => handleTransition(ticket._id, 'resolved')}
                            >
                              <ArrowLeft size={13} />
                              Resolve
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </main>

      {/* Slide-over create ticket form panel */}
      <div className={`backdrop ${isFormOpen ? 'open' : ''}`} onClick={() => setIsFormOpen(false)}>
        <div className={`slide-over ${isFormOpen ? 'open' : ''}`} onClick={(e) => e.stopPropagation()}>
          <div className="slide-over-header">
            <h2 className="slide-over-title">Create New Support Ticket</h2>
            <button className="btn-close" onClick={() => setIsFormOpen(false)}>
              <X size={20} />
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <div className="slide-over-body">
              {/* Customer Email */}
              <div className="form-group">
                <label className="form-label">Customer Email Address</label>
                <div style={{ position: 'relative' }}>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="customer@domain.com"
                    value={formData.customerEmail}
                    onChange={(e) => setFormData({ ...formData, customerEmail: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
                {formErrors.customerEmail && (
                  <span className="inline-error">
                    <AlertTriangle /> {formErrors.customerEmail}
                  </span>
                )}
              </div>

              {/* Subject */}
              <div className="form-group">
                <label className="form-label">Subject</label>
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="Summary of the customer issue..."
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                />
                {formErrors.subject && (
                  <span className="inline-error">
                    <AlertTriangle /> {formErrors.subject}
                  </span>
                )}
              </div>

              {/* Description */}
              <div className="form-group">
                <label className="form-label">Issue Description</label>
                <textarea 
                  className="form-textarea" 
                  placeholder="Detail the problem steps, errors, or customer situation..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
                {formErrors.description && (
                  <span className="inline-error">
                    <AlertTriangle /> {formErrors.description}
                  </span>
                )}
              </div>

              {/* Priority */}
              <div className="form-group">
                <label className="form-label">SLA Severity (Priority)</label>
                <select 
                  className="form-select"
                  value={formData.priority}
                  onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                >
                  <option value="low">Low Priority (72 hour target)</option>
                  <option value="medium">Medium Priority (24 hour target)</option>
                  <option value="high">High Priority (4 hour target)</option>
                  <option value="urgent">Urgent Priority (1 hour target)</option>
                </select>
              </div>
            </div>

            <div className="slide-over-footer">
              <button type="button" className="btn-secondary" onClick={() => setIsFormOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit Ticket'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export default App;
