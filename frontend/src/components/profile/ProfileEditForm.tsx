import { useState } from 'react';
import { userService } from '../../services/user.service';

type ProfileEditFormProps = {
  initialName: string;
  onProfileUpdated?: () => void;
};

export const ProfileEditForm = ({ initialName, onProfileUpdated }: ProfileEditFormProps) => {
  const [name, setName] = useState(initialName);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files[0]) {
      setAvatarFile(event.target.files[0]);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    setStatus(null);

    try {
      let nextAvatarUrl: string | null = null;

      // Update profile name
      if (name !== initialName) {
        await userService.updateProfile(name);
      }

      // Upload avatar if selected
      if (avatarFile) {
        const uploadResult = await userService.uploadAvatar(avatarFile);
        nextAvatarUrl = uploadResult.avatar_url;
      }

      setStatus('Profile updated successfully!');
      setAvatarFile(null);

      // Notify parent component to reload
      if (onProfileUpdated) {
        onProfileUpdated();
      }

      window.dispatchEvent(new CustomEvent('user:profile-updated', {
        detail: {
          full_name: name,
          avatar_url: nextAvatarUrl,
        },
      }));
    } catch (error) {
      console.error('Failed to update profile:', error);
      setStatus('Failed to update profile. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <section className="dashboard-section profile-section profile-section--edit">
      <div className="section-header">
        <h2>Edit Profile</h2>
        <p>Update your display name and avatar image.</p>
      </div>
      <form className="profile-form" onSubmit={handleSubmit}>
        <label className="form-field">
          Display name
          <input 
            value={name} 
            onChange={(event) => setName(event.target.value)}
            disabled={isLoading}
          />
        </label>
        <label className="form-field">
          Avatar
          <input 
            type="file" 
            accept="image/*" 
            onChange={handleAvatarChange}
            disabled={isLoading}
          />
          {avatarFile && <span className="helper-text">Selected: {avatarFile.name}</span>}
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={isLoading}>
            {isLoading ? 'Saving...' : 'Save changes'}
          </button>
          {status && <span className="helper-text">{status}</span>}
        </div>
      </form>
    </section>
  );
};
