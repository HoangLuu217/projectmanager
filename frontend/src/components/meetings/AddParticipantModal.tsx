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
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openDropdown, setOpenDropdown] = useState(false);

  // Filter out already added users
  const addedUserIds = currentParticipants
    .map((p: any) => p.user_id || p.userId || p.id)
    .filter(Boolean);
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
      setSelectedUserId(null);
      setOpenDropdown(false);
      await onSuccess();
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi thêm người tham gia';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const getSelectedUserName = () => {
    if (!selectedUserId) return '-- Chọn người --';
    const user = availableUsers.find(u => u.id === selectedUserId);
    return user ? user.full_name || user.username || 'Unknown' : 'Unknown';
  };

  const handleClose = () => {
    setSelectedUserId(null);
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
            Thêm Người Tham Gia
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
            Người Tham Gia Hiện Tại ({currentParticipants?.length || 0})
          </h3>
          {currentParticipants && currentParticipants.length > 0 ? (
            <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid #d1d5db', borderRadius: '8px', padding: '8px' }}>
              {currentParticipants.map((p: any) => (
                <div key={p.id} style={{ padding: '8px', fontSize: '13px', color: '#1f2937', borderBottom: '1px solid #e5e7eb' }}>
                  {p.user?.full_name || p.full_name || p.username || 'Unknown'}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '8px', fontSize: '13px', color: '#9ca3af', background: '#f9fafb', borderRadius: '6px' }}>
              Chưa có người tham gia
            </div>
          )}
        </div>

        {/* Error Message */}
        {error && <div style={{ padding: '8px 12px', marginBottom: '16px', borderRadius: '6px', background: '#fee2e2', color: '#dc2626', fontSize: '13px' }}>{error}</div>}

        {/* User Selector - Dropdown Button */}
        <div style={{ position: 'relative', marginBottom: '20px' }}>
          <label style={{ display: 'block', marginBottom: '6px', fontWeight: 600, fontSize: '13px', color: '#1f2937' }}>
            Chọn Người Dùng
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
                <button
                  key={user.id}
                  type="button"
                  onClick={() => {
                    setSelectedUserId(user.id);
                    setOpenDropdown(false);
                  }}
                  style={{
                    display: 'block',
                    width: '100%',
                    padding: '8px 12px',
                    textAlign: 'left',
                    background: selectedUserId === user.id ? '#dbeafe' : 'transparent',
                    border: 'none',
                    color: '#1f2937',
                    fontSize: '13px',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  {user.full_name || user.username || 'Unknown'} {user.email ? `(${user.email})` : ''}
                </button>
              ))}
            </div>
          )}
        </div>

        {unaddedUsers.length === 0 && (
          <div style={{ padding: '12px', background: '#f0f9ff', border: '1px solid #bfdbfe', borderRadius: '6px', color: '#0369a1', fontSize: '13px', marginBottom: '20px' }}>
            Tất cả thành viên dự án đã được thêm vào cuộc họp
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
            Hủy
          </button>
          <button
            onClick={handleAdd}
            disabled={!selectedUserId || loading}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: 'none',
              background: selectedUserId && !loading ? '#3b82f6' : '#d1d5db',
              color: '#fff',
              fontSize: '13px',
              cursor: selectedUserId && !loading ? 'pointer' : 'not-allowed',
              fontWeight: 600,
            }}
          >
            {loading ? 'Đang thêm...' : 'Thêm'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddParticipantModal;
