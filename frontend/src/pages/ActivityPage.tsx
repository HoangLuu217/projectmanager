import { useEffect, useState } from 'react';
import { ActivityTable } from '../components/profile/ActivityTable';
import { userService, type UserActivity } from '../services/user.service';

export const ActivityPage = () => {
  const [activities, setActivities] = useState<UserActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadActivities();
  }, []);

  const loadActivities = async () => {
    try {
      setLoading(true);
      setError(null);
      const userActivities = await userService.getUserActivities(100);
      setActivities(userActivities);
    } catch (err) {
      console.error('Failed to load user activity:', err);
      setError('Unable to load activity feed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ActivityTable
      activities={activities}
      loading={loading}
      error={error}
      onRetry={() => void loadActivities()}
    />
  );
};
