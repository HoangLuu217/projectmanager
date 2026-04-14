import React, { useState, useEffect } from 'react';
import { meetingAPI } from '../../api/meeting.api';
import { teamService, Team } from '../../services/team.service';

export interface User {
  id: number;
  username?: string;
  full_name?: string;
  email?: string;
}

export interface AddParticipantModalProps {
  isOpen: boolean;
  projectId: number;
  meetingId: number;
  currentParticipants: any[];
  availableUsers: User[];
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

type MeetingParticipantLike = {
  id: number;
  user_id?: number;
  userId?: number;
  username?: string;
  full_name?: string;
  user?: {
    id?: number;
    full_name?: string;
    username?: string;
    email?: string;
  };
};

const asArray = <T,>(value: unknown): T[] => {
  if (Array.isArray(value)) {
    return value as T[];
  }

  if (value && typeof value === 'object') {
    const nested = (value as { data?: unknown }).data;
    if (Array.isArray(nested)) {
      return nested as T[];
    }
  }

  return [];
};

const extractParticipantUserId = (participant: MeetingParticipantLike): number | null => {
  const userId = participant.user_id ?? participant.userId ?? participant.user?.id;
  return typeof userId === 'number' ? userId : null;
};

const getParticipantDisplayName = (participant: MeetingParticipantLike): string =>
  participant.user?.full_name ||
  participant.full_name ||
  participant.user?.username ||
  participant.username ||
  'Unknown';

const AddParticipantModal: React.FC<AddParticipantModalProps> = ({
  isOpen,
  projectId,
  meetingId,
  currentParticipants,
  availableUsers,
  onClose,
  onSuccess,
}) => {
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [teams, setTeams] = useState<Team[]>([]);
  const [removingParticipantId, setRemovingParticipantId] = useState<number | null>(null);
  const [removedParticipantIds, setRemovedParticipantIds] = useState<number[]>([]);
  const [participantsFromApi, setParticipantsFromApi] = useState<MeetingParticipantLike[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openDropdown, setOpenDropdown] = useState(false);

  // Filter out already added users and removed participants
  const sourceParticipants = participantsFromApi ?? currentParticipants;
  const visibleParticipants = sourceParticipants.filter(
    (p: MeetingParticipantLike) => !removedParticipantIds.includes(p.id)
  );
  const addedUserIds = visibleParticipants
    .map((p: MeetingParticipantLike) => extractParticipantUserId(p))
    .filter((id): id is number => typeof id === 'number');
  const unaddedUsers = availableUsers.filter((user: User) => !addedUserIds.includes(user.id));

  const refreshParticipants = async () => {
    if (!meetingId) {
      setParticipantsFromApi(null);
      return;
    }

    try {
      const participantsRes = await meetingAPI.getParticipants(meetingId);
      setParticipantsFromApi(asArray<MeetingParticipantLike>(participantsRes?.data?.data));
    } catch {
      setParticipantsFromApi(asArray<MeetingParticipantLike>(currentParticipants));
    }
  };

  // Reset removed participant list when modal closes or participants change
  useEffect(() => {
    if (!isOpen) {
      setRemovedParticipantIds([]);
      setSelectedTeamId(null);
      setSelectedUserIds([]);
      setParticipantsFromApi(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      void refreshParticipants();
    }
  }, [isOpen, meetingId]);

  useEffect(() => {
    const loadTeams = async () => {
      if (!isOpen || !projectId) return;
      try {
        setTeamsLoading(true);
        const teamList = await teamService.getTeamsByProject(projectId);
        setTeams(asArray<Team>(teamList));
      } catch {
        setTeams([]);
      } finally {
        setTeamsLoading(false);
      }
    };

    loadTeams();
  }, [isOpen, projectId]);

  const handleAdd = async () => {
    try {
      setLoading(true);
      setError(null);

      if (selectedTeamId) {
        const teamMembers = await teamService.getTeamMembers(projectId, selectedTeamId);
        const normalizedTeamMembers = asArray<any>(teamMembers);
        const teamUserIds = Array.from(
          new Set(
            normalizedTeamMembers
              .map((member) => member.user_id || member.user?.id)
              .filter((id): id is number => typeof id === 'number')
          )
        );

        const eligibleUserIds = teamUserIds.filter((id) => !addedUserIds.includes(id));

        if (eligibleUserIds.length === 0) {
          setError('All users in this team are already participants');
          return;
        }

        const results = await Promise.allSettled(
          eligibleUserIds.map((userId) =>
            meetingAPI.addParticipant(meetingId, userId, 'PARTICIPANT')
          )
        );

        const failedCount = results.filter((result) => result.status === 'rejected').length;
        if (failedCount === eligibleUserIds.length) {
          setError('Could not add team members to meeting');
          return;
        }

        if (failedCount > 0) {
          setError(`Added ${eligibleUserIds.length - failedCount}/${eligibleUserIds.length} team members`);
        }
      } else if (selectedUserIds.length > 0) {
        const eligibleUserIds = selectedUserIds.filter((id) => !addedUserIds.includes(id));
        if (eligibleUserIds.length === 0) {
          setError('Selected users are already participants');
          return;
        }

        const results = await Promise.allSettled(
          eligibleUserIds.map((userId) =>
            meetingAPI.addParticipant(meetingId, userId, 'PARTICIPANT')
          )
        );

        const failedCount = results.filter((result) => result.status === 'rejected').length;
        if (failedCount === eligibleUserIds.length) {
          setError('Could not add selected users to meeting');
          return;
        }

        if (failedCount > 0) {
          setError(`Added ${eligibleUserIds.length - failedCount}/${eligibleUserIds.length} selected users`);
        }
      } else {
        setError('Please select a user or a team');
        return;
      }

      setSelectedUserIds([]);
      setSelectedTeamId(null);
      setOpenDropdown(false);
      await refreshParticipants();
      await onSuccess();
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error adding participant';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveParticipant = async (participantId: number) => {
    try {
      setRemovingParticipantId(participantId);
      setError(null);
      // Optimistically remove from UI
      setRemovedParticipantIds(prev => [...prev, participantId]);
      
      await meetingAPI.removeParticipant(meetingId, participantId);
      await refreshParticipants();
      await onSuccess();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error removing participant';
      setError(message);
      // Revert optimistic update on error
      setRemovedParticipantIds(prev => prev.filter(id => id !== participantId));
    } finally {
      setRemovingParticipantId(null);
    }
  };

  const getSelectedUserName = () => {
    if (selectedUserIds.length === 0) return '-- Select user(s) --';
    if (selectedUserIds.length === 1) {
      const user = availableUsers.find((u) => u.id === selectedUserIds[0]);
      return user ? user.full_name || user.username || 'Unknown' : 'Unknown';
    }
    return `${selectedUserIds.length} users selected`;
  };

  const toggleUserSelection = (userId: number) => {
    setSelectedTeamId(null);
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleClose = () => {
    setSelectedUserIds([]);
    setSelectedTeamId(null);
    setError(null);
    setOpenDropdown(false);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2000,
      }}
      onClick={handleClose}
    >
      <div
        style={{
          backgroundColor: 'white',
          borderRadius: '8px',
          padding: '24px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
          maxWidth: '500px',
          width: '90%',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#1f2937' }}>
            Add Participant
          </h2>
          <button
            onClick={handleClose}
            style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#9ca3af', padding: 0 }}
          >
            ✕
          </button>
        </div>

        {/* Current Participants */}
        <div style={{ marginBottom: '20px' }}>
          <h3 style={{ fontSize: '13px', fontWeight: 600, marginBottom: '8px', color: '#374151' }}>
            Current Participants ({visibleParticipants?.length || 0})
          </h3>
          {visibleParticipants && visibleParticipants.length > 0 ? (
            <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid #d1d5db', borderRadius: '8px' }}>
              {visibleParticipants.map((p: any) => (
                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', fontSize: '13px', color: '#1f2937', borderBottom: '1px solid #e5e7eb' }}>
                  <span>{getParticipantDisplayName(p)}</span>
                  <button
                    onClick={() => handleRemoveParticipant(p.id)}
                    disabled={removingParticipantId === p.id}
                    style={{
                      padding: '4px 8px',
                      fontSize: '11px',
                      background: '#ef4444',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: removingParticipantId === p.id ? 'not-allowed' : 'pointer',
                      opacity: removingParticipantId === p.id ? 0.6 : 1,
                    }}
                    title="Remove participant"
                  >
                    {removingParticipantId === p.id ? 'Removing...' : '✕'}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '8px', fontSize: '13px', color: '#9ca3af', background: '#f9fafb', borderRadius: '6px' }}>
              No participants yet
            </div>
          )}
        </div>

        {/* Error Message */}
        {error && <div style={{ padding: '8px 12px', marginBottom: '16px', borderRadius: '6px', background: '#fee2e2', color: '#dc2626', fontSize: '13px' }}>{error}</div>}

        {/* User Selector - Dropdown Button */}
        <div style={{ position: 'relative', marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#1f2937' }}>
            Select User
          </label>
          <button
            type="button"
            onClick={() => setOpenDropdown(!openDropdown)}
            disabled={loading}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #d1d5db',
              fontSize: '13px',
              textAlign: 'left',
              background: '#fff',
              color: '#1f2937',
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              transition: 'all 0.2s',
            }}
          >
            {getSelectedUserName()}
            <span style={{ fontSize: '10px', marginLeft: '8px' }}>▼</span>
          </button>

          {openDropdown && unaddedUsers.length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                marginTop: '4px',
                border: '1px solid #d1d5db',
                borderRadius: '8px',
                background: '#fff',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                zIndex: 1000,
                maxHeight: '200px',
                overflowY: 'auto',
              }}
            >
              {unaddedUsers.map((user) => (
                <div
                  key={user.id}
                  onClick={() => toggleUserSelection(user.id)}
                  style={{
                    display: 'block',
                    width: '100%',
                    padding: '8px 12px',
                    textAlign: 'left',
                    background: selectedUserIds.includes(user.id) ? '#dbeafe' : 'transparent',
                    border: 'none',
                    color: '#1f2937',
                    fontSize: '13px',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedUserIds.includes(user.id)}
                    onChange={() => {}}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleUserSelection(user.id);
                    }}
                    style={{ marginRight: '8px' }}
                  />
                  {user.full_name || user.username || 'Unknown'} {user.email ? `(${user.email})` : ''}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Team Selector */}
        <div style={{ marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#1f2937' }}>
            Or Select Team
          </label>
          <select
            value={selectedTeamId || ''}
            onChange={(event) => {
              const value = event.target.value;
              setSelectedTeamId(value ? Number(value) : null);
              if (value) {
                setSelectedUserIds([]);
                setOpenDropdown(false);
              }
            }}
            disabled={teamsLoading || loading}
            style={{
              width: '100%',
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #d1d5db',
              fontSize: '13px',
              background: '#fff',
              color: '#1f2937',
              cursor: teamsLoading || loading ? 'not-allowed' : 'pointer',
            }}
          >
            <option value="">-- Select a team --</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </div>

        {unaddedUsers.length === 0 && (
          <div style={{ padding: '12px', background: '#f0f9ff', border: '1px solid #bfdbfe', borderRadius: '6px', color: '#0369a1', fontSize: '13px', marginBottom: '20px' }}>
            All project members have been added to this meeting
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <button
            onClick={handleClose}
            disabled={loading}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: '1px solid #d1d5db',
              background: '#f3f4f6',
              color: '#1f2937',
              fontSize: '13px',
              cursor: loading ? 'not-allowed' : 'pointer',
              fontWeight: 600,
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleAdd}
            disabled={(selectedUserIds.length === 0 && !selectedTeamId) || loading}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: 'none',
              background: (selectedUserIds.length > 0 || selectedTeamId) && !loading ? '#0f766e' : '#d1d5db',
              color: '#fff',
              fontSize: '13px',
              cursor: (selectedUserIds.length > 0 || selectedTeamId) && !loading ? 'pointer' : 'not-allowed',
              fontWeight: 600,
            }}
          >
            {loading ? 'Adding...' : 'Add'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddParticipantModal;
