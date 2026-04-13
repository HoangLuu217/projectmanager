import express, { Router } from 'express';
import * as meetingController from '../controllers/meeting.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';

const router: Router = express.Router();

// Apply authentication middleware to all routes
router.use(authenticateAccessToken);

/* ==========================================
   MEETING MANAGEMENT - SPECIFIC ROUTES FIRST
========================================== */

// Get all meetings for a project
router.get('/project/:projectId', meetingController.getMeetingsByProject);

// Get all meetings for a sprint
router.get('/sprint/:sprintId', meetingController.getMeetingsBySprint);

// Create a new meeting
router.post('/', meetingController.createMeeting);

/* ==========================================
   MEETING MANAGEMENT - DYNAMIC ROUTES
========================================== */

// Get meeting by ID
router.get('/:id', meetingController.getMeeting);

// Update meeting
router.put('/:id', meetingController.updateMeeting);

// Start meeting
router.post('/:id/start', meetingController.startMeeting);

// End meeting
router.post('/:id/end', meetingController.endMeeting);

// Get meeting join link
router.get('/:id/join-link', meetingController.getMeetingJoinLink);

// Delete meeting
router.delete('/:id', meetingController.deleteMeeting);

/* ==========================================
   PARTICIPANT MANAGEMENT
========================================== */

// Add participant to meeting
router.post('/:id/participants', meetingController.addParticipant);

// Remove participant from meeting
router.post('/:id/participants/remove', meetingController.removeParticipant);

// Get meeting participants
router.get('/:id/participants', meetingController.getParticipants);

export default router;
