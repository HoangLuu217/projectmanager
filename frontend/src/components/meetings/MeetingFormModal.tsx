import React, { useState, useEffect } from 'react';

export interface MeetingFormData {
  title: string;
  description: string;
  meeting_type: 'CUSTOM' | 'SPRINT_SYNC' | 'STANDUP' | 'RETROSPECTIVE' | 'PLANNING';
  start_time: string;
  max_participants: string;
  recording_link?: string;
}

export interface MeetingFormModalProps {
  isOpen: boolean;
  isEditing?: boolean;
  initialData?: MeetingFormData;
  onClose: () => void;
  onSubmit: (data: MeetingFormData) => Promise<void>;
  loading?: boolean;
}

const MeetingFormModal: React.FC<MeetingFormModalProps> = ({
  isOpen,
  isEditing = false,
  initialData,
  onClose,
  onSubmit,
  loading = false,
}) => {
  const [formData, setFormData] = useState<MeetingFormData>({
    title: '',
    description: '',
    meeting_type: 'CUSTOM',
    start_time: '',
    max_participants: '',
  });

  useEffect(() => {
    if (initialData) {
      setFormData(initialData);
    } else {
      setFormData({
        title: '',
        description: '',
        meeting_type: 'CUSTOM',
        start_time: '',
        max_participants: '',
      });
    }
  }, [initialData, isOpen]);

  const getMinDateTimeLocal = () => {
    const now = new Date();
    const offsetMs = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      alert('Please enter meeting name');
      return;
    }
    if (!formData.start_time) {
      alert('Please select a start time');
      return;
    }

    const selectedStartTime = new Date(formData.start_time).getTime();
    if (selectedStartTime < Date.now()) {
      alert('Start time cannot be in the past');
      return;
    }

    try {
      await onSubmit(formData);
      onClose();
    } catch (error) {
      // Error is handled by parent component
    }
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
        padding: '16px',
        zIndex: 2000,
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: 'white',
          borderRadius: '10px',
          padding: '24px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
          maxWidth: '560px',
          width: '100%',
          maxHeight: '88vh',
          overflow: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '16px',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600, color: '#1f2937' }}>
            {isEditing ? 'Update Meeting' : 'Create New Meeting'}
          </h2>
          <button
            onClick={onClose}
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

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Title */}
          <div>
            <label style={{ fontSize: '14px', fontWeight: 500, color: '#374151', marginBottom: '6px', display: 'block' }}>
              Meeting Name *
            </label>
            <input
              type="text"
              name="title"
              value={formData.title}
              onChange={handleChange}
              placeholder="Enter meeting name"
              style={{
                width: '100%',
                padding: '9px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '8px',
                fontSize: '14px',
                boxSizing: 'border-box',
              }}
              required
            />
          </div>

          {/* Meeting Type */}
          <div>
            <label style={{ fontSize: '14px', fontWeight: 500, color: '#374151', marginBottom: '6px', display: 'block' }}>
              Meeting Type
            </label>
            <select
              name="meeting_type"
              value={formData.meeting_type}
              onChange={handleChange}
              style={{
                width: '100%',
                padding: '9px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '8px',
                fontSize: '14px',
                boxSizing: 'border-box',
                backgroundColor: 'white',
              }}
            >
              <option value="CUSTOM">Custom</option>
              <option value="SPRINT_SYNC">Sprint Sync</option>
              <option value="STANDUP">Standup</option>
              <option value="RETROSPECTIVE">Retrospective</option>
              <option value="PLANNING">Planning</option>
            </select>
          </div>

          {/* Description */}
          <div>
            <label style={{ fontSize: '14px', fontWeight: 500, color: '#374151', marginBottom: '6px', display: 'block' }}>
              Description
            </label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              placeholder="Enter meeting description (optional)"
              style={{
                width: '100%',
                padding: '9px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '8px',
                fontSize: '14px',
                boxSizing: 'border-box',
                minHeight: '72px',
                resize: 'vertical',
                fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Start Time */}
          <div>
            <label style={{ fontSize: '14px', fontWeight: 500, color: '#374151', marginBottom: '6px', display: 'block' }}>
              Start Time *
            </label>
            <input
              type="datetime-local"
              name="start_time"
              value={formData.start_time}
              onChange={handleChange}
              style={{
                width: '100%',
                padding: '9px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '8px',
                fontSize: '14px',
                boxSizing: 'border-box',
              }}
              min={getMinDateTimeLocal()}
              required
            />
          </div>

          {/* Max Participants */}
          <div>
            <label style={{ fontSize: '14px', fontWeight: 500, color: '#374151', marginBottom: '6px', display: 'block' }}>
              Max Participants (Optional)
            </label>
            <input
              type="number"
              name="max_participants"
              value={formData.max_participants}
              onChange={handleChange}
              placeholder="No limit if left empty"
              style={{
                width: '100%',
                padding: '9px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '8px',
                fontSize: '14px',
                boxSizing: 'border-box',
              }}
              min="1"
            />
          </div>

          {/* Recording Link (only in edit mode) */}
          {isEditing && (
            <div>
              <label style={{ fontSize: '14px', fontWeight: 500, color: '#374151', marginBottom: '6px', display: 'block' }}>
                Recording Storage Link (Optional)
              </label>
              <input
                type="url"
                name="recording_link"
                value={formData.recording_link || ''}
                onChange={handleChange}
                placeholder="https://example.com/recording"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  border: '1px solid #d1d5db',
                  borderRadius: '8px',
                  fontSize: '14px',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          )}

          {/* Actions */}
          <div
            style={{
              display: 'flex',
              gap: '12px',
              justifyContent: 'flex-end',
              marginTop: '12px',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              style={{
                padding: '9px 16px',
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
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              style={{
                padding: '9px 16px',
                backgroundColor: '#3b82f6',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                cursor: loading ? 'not-allowed' : 'pointer',
                fontSize: '14px',
                fontWeight: 500,
                opacity: loading ? 0.6 : 1,
              }}
            >
              {loading ? 'Processing...' : isEditing ? 'Update' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default MeetingFormModal;
