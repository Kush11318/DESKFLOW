import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import express from 'express';
import ticketRouter from './routes/tickets.js';
import Ticket from './models/Ticket.js';

async function runTests() {
  console.log('--- STARTING DESKFLOW BACKEND TEST SUITE ---');
  let mongoServer;
  
  try {
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
    console.log('Connected to In-Memory MongoDB.');

    const app = express();
    app.use(express.json());
    app.use('/tickets', ticketRouter);

    // Dynamic Server Start for End-to-End API Testing
    const server = app.listen(0);
    const { port } = server.address();
    const baseUrl = `http://localhost:${port}/tickets`;
    console.log(`Test server listening on ${baseUrl}`);

    // Helper fetch function
    async function request(method, path = '', body = null) {
      const url = `${baseUrl}${path}`;
      const options = {
        method,
        headers: { 'Content-Type': 'application/json' }
      };
      if (body) {
        options.body = JSON.stringify(body);
      }
      const res = await fetch(url, options);
      const isJson = res.headers.get('content-type')?.includes('application/json');
      const data = isJson ? await res.json() : await res.text();
      return { status: res.status, data };
    }

    let ticketId;

    // Test 1: POST /tickets - Create ticket (Valid)
    console.log('\nTest 1: Creating a valid ticket...');
    const createRes = await request('POST', '', {
      subject: 'Unable to connect to database',
      description: 'The server keeps throwing connection timeout errors.',
      customerEmail: 'customer@example.com',
      priority: 'high'
    });
    
    if (createRes.status === 201 && createRes.data.status === 'open' && createRes.data.slaBreached === false) {
      console.log('✅ PASS: Ticket created successfully with default status "open", ageMinutes 0, slaBreached false.');
      ticketId = createRes.data._id;
    } else {
      throw new Error(`FAIL: Unexpected create response status ${createRes.status}, data: ${JSON.stringify(createRes.data)}`);
    }

    // Test 2: POST /tickets - Validation failures
    console.log('\nTest 2: Verifying form validations...');
    const invalidEmailRes = await request('POST', '', {
      subject: 'Valid Subject',
      description: 'Valid Description',
      customerEmail: 'not-an-email',
      priority: 'high'
    });
    if (invalidEmailRes.status === 400) {
      console.log('✅ PASS: Rejected invalid email format.');
    } else {
      throw new Error(`FAIL: Allowed invalid email format, status ${invalidEmailRes.status}`);
    }

    const badPriorityRes = await request('POST', '', {
      subject: 'Valid Subject',
      description: 'Valid Description',
      customerEmail: 'customer@example.com',
      priority: 'critical-high'
    });
    if (badPriorityRes.status === 400) {
      console.log('✅ PASS: Rejected invalid priority enum value.');
    } else {
      throw new Error(`FAIL: Allowed invalid priority enum, status ${badPriorityRes.status}`);
    }

    // Test 3: PATCH /tickets/:id - Valid Transition open -> in_progress
    console.log('\nTest 3: Testing status transitions...');
    const patch1 = await request('PATCH', `/${ticketId}`, { status: 'in_progress' });
    if (patch1.status === 200 && patch1.data.status === 'in_progress') {
      console.log('✅ PASS: Allowed valid transition "open" -> "in_progress".');
    } else {
      throw new Error(`FAIL: Transition "open" -> "in_progress" failed, status ${patch1.status}, msg: ${JSON.stringify(patch1.data)}`);
    }

    // Test 4: PATCH /tickets/:id - Invalid Transition in_progress -> closed (should fail)
    const patch2 = await request('PATCH', `/${ticketId}`, { status: 'closed' });
    if (patch2.status === 400) {
      console.log('✅ PASS: Correctly rejected invalid skipping transition "in_progress" -> "closed".');
    } else {
      throw new Error(`FAIL: Incorrectly allowed skipping transition "in_progress" -> "closed", status ${patch2.status}`);
    }

    // Test 5: PATCH /tickets/:id - Valid Transition in_progress -> resolved
    const patch3 = await request('PATCH', `/${ticketId}`, { status: 'resolved' });
    if (patch3.status === 200 && patch3.data.status === 'resolved' && patch3.data.resolvedAt !== null) {
      console.log('✅ PASS: Allowed transition "in_progress" -> "resolved" and set resolvedAt automatically.');
    } else {
      throw new Error(`FAIL: Transition "in_progress" -> "resolved" failed, status ${patch3.status}, data: ${JSON.stringify(patch3.data)}`);
    }

    // Test 6: PATCH /tickets/:id - Valid Backward Transition resolved -> in_progress
    const patch4 = await request('PATCH', `/${ticketId}`, { status: 'in_progress' });
    if (patch4.status === 200 && patch4.data.status === 'in_progress' && patch4.data.resolvedAt === null) {
      console.log('✅ PASS: Allowed backward transition "resolved" -> "in_progress" and cleared resolvedAt.');
    } else {
      throw new Error(`FAIL: Backward transition "resolved" -> "in_progress" failed, status ${patch4.status}, data: ${JSON.stringify(patch4.data)}`);
    }

    // Test 7: SLA breach and resolved age duration calculations
    console.log('\nTest 7: Verifying SLA calculations...');
    const now = new Date();
    
    // Test 7a: High priority ticket created 5 hours ago (Target 4 hours), unresolved
    const fiveHoursAgo = new Date(now.getTime() - 5 * 60 * 60 * 1000);
    await Ticket.findByIdAndUpdate(ticketId, { createdAt: fiveHoursAgo });
    
    const getRes = await request('GET', `?priority=high`);
    const fetchedTicket = getRes.data.find(t => t._id === ticketId);
    if (fetchedTicket && fetchedTicket.ageMinutes >= 300 && fetchedTicket.slaBreached === true) {
      console.log(`✅ PASS: High priority ticket created 5 hours ago correctly computed ageMinutes (${fetchedTicket.ageMinutes}) and flagged slaBreached: true.`);
    } else {
      throw new Error(`FAIL: SLA breach calculation for unresolved ticket. Ticket: ${JSON.stringify(fetchedTicket)}`);
    }

    // Test 7b: High priority ticket created 5 hours ago, resolved 3 hours ago (duration 2 hours < 4 hours target)
    const threeHoursAgo = new Date(now.getTime() - 3 * 60 * 60 * 1000);
    await request('PATCH', `/${ticketId}`, { status: 'resolved' });
    await Ticket.findByIdAndUpdate(ticketId, { resolvedAt: threeHoursAgo });

    const getRes2 = await request('GET');
    const fetchedTicket2 = getRes2.data.find(t => t._id === ticketId);
    if (fetchedTicket2 && fetchedTicket2.ageMinutes === 120 && fetchedTicket2.slaBreached === false) {
      console.log(`✅ PASS: Resolved ticket stopped growing ageMinutes at 120 (2h) and correctly computed slaBreached: false.`);
    } else {
      throw new Error(`FAIL: SLA calculation for resolved ticket. Ticket: ${JSON.stringify(fetchedTicket2)}`);
    }

    // Test 8: GET /tickets/stats - Aggregated stats
    console.log('\nTest 8: Testing Stats aggregation...');
    // Create an urgent ticket that is breached and open
    const urgentCreate = await request('POST', '', {
      subject: 'Urgent DB breach',
      description: 'Database is leaking logs',
      customerEmail: 'sec@example.com',
      priority: 'urgent'
    });
    // Set its created time to 2 hours ago (urgent target is 1 hour)
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    await Ticket.findByIdAndUpdate(urgentCreate.data._id, { createdAt: twoHoursAgo });

    const statsRes = await request('GET', '/stats');
    if (statsRes.status === 200) {
      const stats = statsRes.data;
      if (stats.statusCounts.resolved === 1 && stats.statusCounts.open === 1 && stats.breachedOpenCount === 1) {
        console.log('✅ PASS: Stats aggregated successfully (1 resolved, 1 open, 1 open-breached).');
      } else {
        throw new Error(`FAIL: Incorrect stats counts: ${JSON.stringify(stats)}`);
      }
    } else {
      throw new Error(`FAIL: Stats endpoint returned status ${statsRes.status}`);
    }

    // Test 9: DELETE /tickets/:id
    console.log('\nTest 9: Cleaning up / Deleting tickets...');
    const deleteRes = await request('DELETE', `/${ticketId}`);
    if (deleteRes.status === 200) {
      console.log('✅ PASS: Ticket deleted successfully.');
    } else {
      throw new Error(`FAIL: Deletion failed with status ${deleteRes.status}`);
    }

    console.log('\n🎉 ALL BACKEND TESTS PASSED SUCCESSFULLY! 🎉');
    
    // Teardown
    server.close();
    await mongoose.disconnect();
    await mongoServer.stop();
    process.exit(0);

  } catch (error) {
    console.error('\n❌ TEST RUN FAILED with error:', error.message);
    if (mongoServer) await mongoServer.stop();
    process.exit(1);
  }
}

runTests();
