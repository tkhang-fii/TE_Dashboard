//Notes: CRUD is Done, but store procedure needs to be changed. This work in not final since I have to add filteration at each entity level. 

// routes/fixtures.js
const express = require('express');
const router = express.Router();
const pool = require('../config/db');

//
//  Basic CRUD
//

// GET all fixtures
router.get('/', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM fixture ORDER BY fixture_id');
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Failed to fetch fixtures' });
  }
});

// GET single fixture by ID
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM fixture WHERE fixture_id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Fixture not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Failed to fetch fixture' });
  }
});

// CREATE a new fixture
router.post('/', async (req, res) => {
  try {
    const { fixture_name, fixture_sn, rack, test_type, current_status, last_heartbeat_time } = req.body;
    const result = await pool.query(
      `INSERT INTO fixture (fixture_name, fixture_sn, rack, test_type, current_status, last_heartbeat_time)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [fixture_name, fixture_sn, rack, test_type, current_status, last_heartbeat_time]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Failed to create fixture' });
  }
});

// UPDATE a fixture
router.put('/:id', async (req, res) => {
  try {
    const { fixture_name, fixture_sn, rack, test_type, current_status, last_heartbeat_time } = req.body;
    const result = await pool.query(
      `UPDATE fixture
       SET fixture_name=$1, fixture_sn=$2, rack=$3, test_type=$4, current_status=$5, last_heartbeat_time=$6
       WHERE fixture_id=$7 RETURNING *`,
      [fixture_name, fixture_sn, rack, test_type, current_status, last_heartbeat_time, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Fixture not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Failed to update fixture' });
  }
});

// DELETE a fixture
router.delete('/:id', async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM fixture WHERE fixture_id = $1 RETURNING *', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Fixture not found' });
    }
    res.json({ message: 'Fixture deleted successfully' });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Failed to delete fixture' });
  }
});

//
//  Advanced Routes
//

// GET fixture summary (with latest health + alarm)
router.get('/summary/all', async (req, res) => {
  try {
    const query = `
      SELECT f.fixture_id, f.fixture_name, f.fixture_sn, f.rack, f.test_type, f.current_status,
             fh.health_percentage, fh.availability, fh.usage, fh.recorded_date,
             fa.alarm_type, fa.created_at as alarm_time
      FROM fixture f
      LEFT JOIN LATERAL (
        SELECT health_percentage, availability, usage, recorded_date
        FROM fixture_health
        WHERE fixture_id = f.fixture_id
        ORDER BY recorded_date DESC
        LIMIT 1
      ) fh ON true
      LEFT JOIN LATERAL (
        SELECT alarm_type, created_at
        FROM fixture_alarm
        WHERE fixture_id = f.fixture_id
        ORDER BY created_at DESC
        LIMIT 1
      ) fa ON true
      ORDER BY f.fixture_id;
    `;
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Failed to fetch fixture summary' });
  }
});

// GET fixture details by ID (slots + events + recent health)
router.get('/:id/details', async (req, res) => {
  try {
    const { id } = req.params;

    // Fixture core info
    const fixture = await pool.query('SELECT * FROM fixture WHERE fixture_id = $1', [id]);
    if (fixture.rows.length === 0) {
      return res.status(404).json({ error: 'Fixture not found' });
    }

    // Slots
    const slots = await pool.query(
      'SELECT * FROM fixture_slot WHERE fixture_id = $1 ORDER BY position',
      [id]
    );

    // Recent health (last 7 records)
    const health = await pool.query(
      `SELECT * FROM fixture_health
       WHERE fixture_id = $1
       ORDER BY recorded_date DESC
       LIMIT 7`,
      [id]
    );

    // Recent events (last 10)
    const events = await pool.query(
      `SELECT * FROM fixture_event
       WHERE fixture_id = $1
       ORDER BY event_date DESC
       LIMIT 10`,
      [id]
    );

    res.json({
      fixture: fixture.rows[0],
      slots: slots.rows,
      health: health.rows,
      events: events.rows
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Failed to fetch fixture details' });
  }
});

module.exports = router;
