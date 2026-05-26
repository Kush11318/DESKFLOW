import express from 'express';
import Ticket from '../models/Ticket.js';

const router = express.Router();

// Define allowed transitions map
const allowedTransitions = {
  open: ['in_progress'],
  in_progress: ['open', 'resolved'],
  resolved: ['in_progress', 'closed'],
  closed: ['resolved']
};

/**
 * @route   POST /tickets
 * @desc    Create a new support ticket
 */
router.post('/', async (req, res) => {
  try {
    const { subject, description, customerEmail, priority } = req.body;

    // Validate request inputs (Model validation will catch these, but let's be explicit and professional)
    if (!subject || !subject.trim()) {
      return res.status(400).json({ error: 'Subject is required' });
    }
    if (!description || !description.trim()) {
      return res.status(400).json({ error: 'Description is required' });
    }
    if (!customerEmail || !customerEmail.trim()) {
      return res.status(400).json({ error: 'Customer email is required' });
    }
    if (!priority) {
      return res.status(400).json({ error: 'Priority is required' });
    }

    const newTicket = new Ticket({
      subject,
      description,
      customerEmail,
      priority,
      status: 'open' // Defaults to open
    });

    const savedTicket = await newTicket.save();
    return res.status(201).json(savedTicket);
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ error: messages.join(', ') });
    }
    console.error('Error creating ticket:', error);
    return res.status(500).json({ error: 'Server error while creating ticket' });
  }
});

/**
 * @route   GET /tickets
 * @desc    List tickets with status, priority, and derived breached filters
 */
router.get('/', async (req, res) => {
  try {
    const { status, priority, breached } = req.query;
    const query = {};

    if (status) {
      query.status = status;
    }

    if (priority) {
      query.priority = priority;
    }

    // Fetch matching tickets
    let tickets = await Ticket.find(query).sort({ createdAt: -1 });

    // Since breached is a derived virtual field, we filter it in-memory
    if (breached !== undefined) {
      const isBreachedFilter = breached === 'true';
      tickets = tickets.filter(ticket => ticket.slaBreached === isBreachedFilter);
    }

    return res.status(200).json(tickets);
  } catch (error) {
    console.error('Error fetching tickets:', error);
    return res.status(500).json({ error: 'Server error while fetching tickets' });
  }
});

/**
 * @route   GET /tickets/stats
 * @desc    Get aggregate stats per status, priority, and SLA-breached currently open tickets
 */
router.get('/stats', async (req, res) => {
  try {
    const tickets = await Ticket.find({});
    
    const statusCounts = {
      open: 0,
      in_progress: 0,
      resolved: 0,
      closed: 0
    };

    const priorityCounts = {
      low: 0,
      medium: 0,
      high: 0,
      urgent: 0
    };

    let breachedOpenCount = 0;

    tickets.forEach(ticket => {
      if (statusCounts[ticket.status] !== undefined) {
        statusCounts[ticket.status]++;
      }
      if (priorityCounts[ticket.priority] !== undefined) {
        priorityCounts[ticket.priority]++;
      }
      
      // SLA-breached tickets currently open (open or in_progress status)
      if (ticket.slaBreached && (ticket.status === 'open' || ticket.status === 'in_progress')) {
        breachedOpenCount++;
      }
    });

    return res.status(200).json({
      statusCounts,
      priorityCounts,
      breachedOpenCount
    });
  } catch (error) {
    console.error('Error fetching stats:', error);
    return res.status(500).json({ error: 'Server error while fetching ticket statistics' });
  }
});

/**
 * @route   PATCH /tickets/:id
 * @desc    Update a ticket (change status with strict transition rules)
 */
router.patch('/:id', async (req, res) => {
  try {
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ error: 'Status is required for update' });
    }

    // Find the ticket first
    const ticket = await Ticket.findById(req.id || req.params.id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const currentStatus = ticket.status;

    // Enforce transition rules if status is changing
    if (currentStatus !== status) {
      const allowed = allowedTransitions[currentStatus] || [];
      if (!allowed.includes(status)) {
        return res.status(400).json({
          error: `Invalid status transition from '${currentStatus}' to '${status}'. Allowed next transitions: ${allowed.length > 0 ? allowed.map(s => `'${s}'`).join(', ') : 'none'}`
        });
      }

      // Handle transitions
      // open -> in_progress -> resolved -> closed
      if (status === 'resolved') {
        ticket.resolvedAt = new Date();
      } else if (currentStatus === 'resolved' && status === 'in_progress') {
        // resolved -> in_progress (moving backwards) clears resolvedAt
        ticket.resolvedAt = null;
      }
      
      ticket.status = status;
    }

    // Save the ticket to run validations and hooks
    const updatedTicket = await ticket.save();
    return res.status(200).json(updatedTicket);
  } catch (error) {
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({ error: messages.join(', ') });
    }
    console.error('Error updating ticket:', error);
    return res.status(500).json({ error: 'Server error while updating ticket' });
  }
});

/**
 * @route   DELETE /tickets/:id
 * @desc    Delete a ticket
 */
router.delete('/:id', async (req, res) => {
  try {
    const ticket = await Ticket.findByIdAndDelete(req.params.id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    return res.status(200).json({ message: 'Ticket deleted successfully', id: req.params.id });
  } catch (error) {
    console.error('Error deleting ticket:', error);
    return res.status(500).json({ error: 'Server error while deleting ticket' });
  }
});

export default router;
