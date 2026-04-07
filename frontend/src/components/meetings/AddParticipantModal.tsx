import React, { useState } from 'react';
import { meetingAPI } from '../../api/meeting.api';

export interface User {
  id: number;
  username?: string;
  full_name?: string;
  email?: string;
}

export interface AddParticipantModalProps {
  isOpen: boolean;
  meetingId: number;
  currentParticipants: any[];
  availableUsers: User[];
  onClose: () => void;
  onSuccess: () => Promise<void>;
}

const AddParticipantModal: React.FC<AddParticipantModalProps> = ({
  isOpen,
  meetingId,
  currentParticipants,
  availableUsers,
  onClose,
  onSuccess,
}) => {
  const [selectedUserId, setSelectedUserId] = useState<number | ''>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filter out already added users
  const addedUserIds = currentParticipants.map((p: any) => p.user_id);
  const unaddedUsers = availableUsers.filter((user: User) => !addedUserIds.includes(user.id));

  const handleAdd = async () => {
    if (!selectedUserId) {
      setError('Vui lòng chọn người dùng');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      await meetingAPI.addParticipant(meetingId, selectedUserId, 'PARTICIPANT');
      setSelectedUserId('');
      await onSuccess();
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi thêm người tham gia';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setSelectedUserId('');
    setError(null);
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
          padding: '32px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
          maxWidth: '500px',
          width: '90%',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '24px',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600, color: '#1f2937' }}>
            Thêm Người Tham Gia
          </h2>
          <button
            onClick={handleClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              color: '#9ca3af',
              padding: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Current Participants */}
        <div style={{ marginBottom: '24px' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 500, marginBottom: '12px', color: '#374151' }}>
            Người Tham Gia Hiện Tại ({currentParticipants?.length || 0})
          </h3>
          {currentParticipants && currentParticipants.length > 0 ? (
            <div
              style={{
                maxHeight: '200px',
                overflowY: 'auto',
                border: '1px solid #e5e7eb',
                borderRadius: '8px',
              }}
            >
              {currentParticipants.map((participant: any) => (
                <div
                  key={participant.id}
                  style={{
                    padding: '12px',
                    borderBottom: '1px solid #e5e7eb',
                    fontSize: '13px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 500, color: '#1f2937' }}>{participant.username}</div>
                    <div style={{ fontSize: '12px', color: '#9ca3af' }}>{participant.email}</div>
                  </div>
                  <span
                    style={{
                      padding: '4px 8px',
                      backgroundColor: participant.role === 'HOST' ? '#d1d5db' : '#e5e7eb',
                      color: '#374151',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontWeight: 500,
                    }}
                  >
                    {participant.role === 'HOST' ? 'Chủ Trì' : 'Tham Gia'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div
              style={{
                padding: '12px',
                backgroundColor: '#f3f4f6',
                borderRadius: '8px',
                color: '#9ca3af',
                fontSize: '13px',
              }}
            >
              Chưa có người tham gia
            </div>
          )}
        </div>

        {/* Error Message */}
        {error && (
          <div
            style={{
              padding: '12px',
              backgroundColor: '#f3f4f6',
              color: '#374151',
              borderRadius: '8px',
              fontSize: '13px',
              marginBottom: '16px',
              borderLeft: '4px solid #9ca3af',
            }}
          >
            {error}
          </div>
        )}

        {/* Add Participant Form */}
        <div style={{ marginBottom: '24px' }}>
          <label style={{ fontSize: '14px', fontWeight: 500, color: '#374151', marginBottom: '8px', display: 'block' }}>
            Chọn Người Dùng
          </label>
          {unaddedUsers.length > 0 ? (
            <>
              <select
                value={selectedUserId}
                onChange={(e) => {
                  setSelectedUserId(e.target.value ? parseInt(e.target.value, 10) : '');
                  setError(null);
                }}
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  border: '1px solid #d1d5db',
                  borderRadius: '8px',
                  fontSize: '14px',
                  boxSizing: 'border-box',
                  backgroundColor: loading ? '#f3f4f6' : 'white',
                  cursor: loading ? 'not-allowed' : 'pointer',
                }}
              >
                <option value="">-- Chọn người dùng --</option>
                {unaddedUsers.map((user: User) => (
                  <option key={user.id} value={user.id}>
                    {user.full_name || user.username} {user.email ? `(${user.email})` : ''}
                  </option>
                ))}
              </select>
              {selectedUserId && (
                <div
                  style={{
                    marginTop: '12px',
                    padding: '12px',
                    backgroundColor: '#f0f9ff',
                    borderRadius: '8px',
                    border: '1px solid #bfdbfe',
                    fontSize: '13px',
                  }}
                >
                  {(() => {
                    const selected = unaddedUsers.find((u: User) => u.id === selectedUserId);
                    return selected ? (
                      <>
                        <div style={{ fontWeight: 500, color: '#1f2937' }}>
                          {selected.full_name || selected.username}
                        </div>
                        {selected.email && (
                          <div style={{ color: '#9ca3af', marginTop: '4px' }}>{selected.email}</div>
                        )}
                      </>
                    ) : null;
                  })()}
                </div>
              )}
            </>
          ) : (
            <div
              style={{
                padding: '12px',
                backgroundColor: '#f3f4f6',
                borderRadius: '8px',
                color: '#9ca3af',
                fontSize: '13px',
              }}
            >
              Tất cả người dùng trong dự án đã được thêm
            </div>
          )}
        </div>

        {/* Actions */}
        <div
          style={{
            display: 'flex',
            gap: '12px',
            justifyContent: 'flex-end',
          }}
        >
          <button
            onClick={handleClose}
            disabled={loading}
            style={{
              padding: '10px 20px',
              backgroundColor: '#9ca3af',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: loading ? 'not-allowed' : 'pointer',
              fontSize: '14px',
              fontWeight: 500,
              opacity: loading ? 0.6 : 1,
            }}
          >
            Hủy
          </button>
          <button
            onClick={handleAdd}
            disabled={loading || !selectedUserId}
            style={{
              padding: '10px 20px',
              backgroundColor: '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: loading || !selectedUserId ? 'not-allowed' : 'pointer',
              fontSize: '14px',
              fontWeight: 500,
              opacity: loading || !selectedUserId ? 0.6 : 1,
            }}
          >
            {loading ? 'Đang Thêm...' : 'Thêm'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddParticipantModal;
