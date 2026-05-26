import mongoose from 'mongoose';

const ticketSchema = new mongoose.Schema({
  subject: {
    type: String,
    required: [true, 'Subject is required'],
    trim: true
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    trim: true
  },
  customerEmail: {
    type: String,
    required: [true, 'Customer email is required'],
    trim: true,
    lowercase: true,
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address']
  },
  priority: {
    type: String,
    required: [true, 'Priority is required'],
    enum: {
      values: ['low', 'medium', 'high', 'urgent'],
      message: 'Priority must be one of: low, medium, high, urgent'
    }
  },
  status: {
    type: String,
    enum: {
      values: ['open', 'in_progress', 'resolved', 'closed'],
      message: 'Status must be one of: open, in_progress, resolved, closed'
    },
    default: 'open'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  resolvedAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: false,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Derived field: ageMinutes
// Minutes between createdAt and now (or resolvedAt if resolved)
ticketSchema.virtual('ageMinutes').get(function() {
  const endTime = this.resolvedAt ? this.resolvedAt : new Date();
  const diffMs = endTime.getTime() - this.createdAt.getTime();
  return Math.max(0, Math.floor(diffMs / 60000));
});

// Derived field: slaBreached
// True if a ticket is still unresolved past its target, or if it was resolved after its target
ticketSchema.virtual('slaBreached').get(function() {
  const age = this.ageMinutes;
  let targetMinutes = 72 * 60; // low: 72 hours (4320 mins)

  switch (this.priority) {
    case 'urgent':
      targetMinutes = 60; // 1 hour
      break;
    case 'high':
      targetMinutes = 4 * 60; // 4 hours (240 mins)
      break;
    case 'medium':
      targetMinutes = 24 * 60; // 24 hours (1440 mins)
      break;
    case 'low':
    default:
      targetMinutes = 72 * 60; // 72 hours (4320 mins)
      break;
  }

  return age > targetMinutes;
});

const Ticket = mongoose.model('Ticket', ticketSchema);

export default Ticket;
