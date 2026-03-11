import React, { useEffect, useState } from 'react';
import {
  getTeams,
  createTeam,
  deleteTeam,
  getTeamMembers,
  addTeamMember,
  removeTeamMember,
  type Team,
  type TeamMember
} from '../api/team.api';
import '../styles/TeamsPage.css';

const TeamsPage: React.FC = () => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [showCreateTeamModal, setShowCreateTeamModal] = useState(false);
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newMemberUserId, setNewMemberUserId] = useState('');
  const [projectId, setProjectId] = useState<number>(1); // Default project ID for testing
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadTeams();
  }, [projectId]);

  const loadTeams = async () => {
    try {
      const data = await getTeams(projectId);
      setTeams(data);
    } catch (error) {
      console.error('Failed to load teams:', error);
    }
  };

  const loadTeamMembers = async (teamId: number) => {
    try {
      setLoading(true);
      const members = await getTeamMembers(projectId, teamId);
      setTeamMembers(members);
    } catch (error) {
      console.error('Failed to load team members:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTeam = async () => {
    if (!newTeamName.trim()) {
      alert('Vui lòng nhập tên team');
      return;
    }

    try {
      await createTeam(projectId, { name: newTeamName });
      setNewTeamName('');
      setShowCreateTeamModal(false);
      await loadTeams();
      alert('Tạo team thành công!');
    } catch (error) {
      console.error('Failed to create team:', error);
      alert('Tạo team thất bại!');
    }
  };

  const handleDeleteTeam = async (teamId: number) => {
    if (!confirm('Bạn có chắc chắn muốn xóa team này?')) {
      return;
    }

    try {
      await deleteTeam(projectId, teamId);
      await loadTeams();
      if (selectedTeam?.id === teamId) {
        setSelectedTeam(null);
        setTeamMembers([]);
      }
      alert('Xóa team thành công!');
    } catch (error) {
      console.error('Failed to delete team:', error);
      alert('Xóa team thất bại!');
    }
  };

  const handleSelectTeam = async (team: Team) => {
    setSelectedTeam(team);
    await loadTeamMembers(team.id);
  };

  const handleAddMember = async () => {
    if (!selectedTeam || !newMemberUserId.trim()) {
      alert('Vui lòng nhập user ID');
      return;
    }

    try {
      await addTeamMember(projectId, selectedTeam.id, { user_id: parseInt(newMemberUserId) });
      setNewMemberUserId('');
      setShowAddMemberModal(false);
      await loadTeamMembers(selectedTeam.id);
      alert('Thêm thành viên thành công!');
    } catch (error) {
      console.error('Failed to add member:', error);
      alert('Thêm thành viên thất bại!');
    }
  };

  const handleRemoveMember = async (memberId: number) => {
    if (!selectedTeam || !confirm('Bạn có chắc chắn muốn xóa thành viên này?')) {
      return;
    }

    const member = teamMembers.find(m => m.id === memberId);
    if (!member) return;

    try {
      await removeTeamMember(projectId, selectedTeam.id, member.user_id);
      await loadTeamMembers(selectedTeam.id);
      alert('Xóa thành viên thành công!');
    } catch (error) {
      console.error('Failed to remove member:', error);
      alert('Xóa thành viên thất bại!');
    }
  };

  return (
    <div className="teams-page">
      <div className="teams-header">
        <h1>👥 Quản lý Teams</h1>
        <div style={{ display: 'flex', gap: '15px', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: '#f8f9fa', padding: '8px 15px', borderRadius: '8px' }}>
            <label style={{ fontWeight: '600', color: '#2c3e50' }}>🎯 Project ID:</label>
            <input
              type="number"
              value={projectId}
              onChange={(e) => setProjectId(parseInt(e.target.value) || 1)}
              style={{ 
                width: '80px', 
                padding: '8px 12px', 
                border: '2px solid #e0e0e0', 
                borderRadius: '6px',
                fontSize: '14px',
                fontWeight: '600'
              }}
            />
          </div>
          <button className="btn-primary" onClick={() => setShowCreateTeamModal(true)}>
            ➕ Tạo Team Mới
          </button>
        </div>
      </div>

      <div className="teams-container">
        <div className="teams-list">
          <h2>📋 Danh sách Teams</h2>
          {teams.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: '#95a5a6' }}>
              <div style={{ fontSize: '48px', marginBottom: '10px' }}>📂</div>
              <p>Chưa có team nào</p>
            </div>
          ) : (
            teams.map((team) => (
              <div
                key={team.id}
                className={`team-item ${selectedTeam?.id === team.id ? 'active' : ''}`}
                onClick={() => handleSelectTeam(team)}
              >
                <div className="team-info">
                  <h3>🏷️ {team.name}</h3>
                </div>
                <button
                  className="btn-danger"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteTeam(team.id);
                  }}
                >
                  🗑️ Xóa
                </button>
              </div>
            ))
          )}
        </div>

        <div className="team-details">
          {selectedTeam ? (
            <>
              <div className="details-header">
                <h2>🏷️ {selectedTeam.name}</h2>
                <button className="btn-primary" onClick={() => setShowAddMemberModal(true)}>
                  ➕ Thêm Thành Viên
                </button>
              </div>

              {loading ? (
                <div className="loading">
                  <div style={{ fontSize: '32px', animation: 'spin 1s linear infinite' }}>⏳</div>
                  <p style={{ marginLeft: '10px' }}>Đang tải...</p>
                </div>
              ) : teamMembers.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', color: '#95a5a6' }}>
                  <div style={{ fontSize: '64px', marginBottom: '15px' }}>👥</div>
                  <p style={{ fontSize: '18px' }}>Chưa có thành viên nào</p>
                  <p style={{ fontSize: '14px', marginTop: '10px' }}>Nhấn "Thêm Thành Viên" để bắt đầu</p>
                </div>
              ) : (
                <div className="members-list">
                  {teamMembers.map((member) => (
                    <div key={member.id} className="member-card">
                      <div className="member-info">
                        <h4>👤 {member.user?.full_name || 'User undefined'}</h4>
                        <p>🆔 User ID: {member.user_id}</p>
                        <p>✅ Status: {member.status}</p>
                      </div>
                      <button
                        className="btn-danger"
                        onClick={() => handleRemoveMember(member.id)}
                      >
                        🗑️ Xóa
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="no-selection">
              <div style={{ fontSize: '72px', marginBottom: '20px' }}>📂</div>
              <p>Chọn một team để xem chi tiết</p>
            </div>
          )}
        </div>
      </div>

      {showCreateTeamModal && (
        <div className="modal-overlay" onClick={() => setShowCreateTeamModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>➕ Tạo Team Mới</h2>
            <input
              type="text"
              placeholder="Nhập tên team..."
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter') handleCreateTeam();
              }}
              autoFocus
            />
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowCreateTeamModal(false)}>
                ❌ Hủy
              </button>
              <button className="btn-primary" onClick={handleCreateTeam}>
                ✅ Tạo Team
              </button>
            </div>
          </div>
        </div>
      )}

      {showAddMemberModal && (
        <div className="modal-overlay" onClick={() => setShowAddMemberModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>👤 Thêm Thành Viên</h2>
            <input
              type="number"
              placeholder="Nhập User ID..."
              value={newMemberUserId}
              onChange={(e) => setNewMemberUserId(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter') handleAddMember();
              }}
              autoFocus
            />
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowAddMemberModal(false)}>
                ❌ Hủy
              </button>
              <button className="btn-primary" onClick={handleAddMember}>
                ✅ Thêm Vào Team
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamsPage;
