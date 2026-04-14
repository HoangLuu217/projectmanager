import React, { useEffect, useRef } from 'react';
import '../../styles/video-meeting-room.css';

interface VideoMeetingRoomProps {
  joinUrl: string;
  meetingId: number;
  isHost: boolean;
  onEnd: () => void;
  onClose: () => void;
}

const VideoMeetingRoom: React.FC<VideoMeetingRoomProps> = ({
  joinUrl,
  meetingId,
  isHost,
  onEnd,
  onClose,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!joinUrl || !containerRef.current) return;

    // Extract room name from URL
    const roomName = joinUrl.split('/').pop()?.split('?')[0] || '';

    // Initialize Jitsi Meet with API
    const jitsiAPI = (window as any).JitsiMeetExternalAPI;

    if (!jitsiAPI) {
      console.error('Jitsi API not available');
      return;
    }

    try {
      const options = {
        roomName: roomName,
        width: '100%',
        height: '100%',
        parentNode: containerRef.current,
        interfaceConfigOverrides: {
          TOOLBAR_BUTTONS: [
            'microphone',
            'camera',
            'closedcaptions',
            'desktop',
            'fullscreen',
            'fodeveryoneelsebut',
            'info',
            'invite',
            'settings',
            'raisehand',
            'videoquality',
            'filmstrip',
            'feedback',
            'stats',
            'shortcuts',
            'tileview',
            'download',
            'help',
            'mute-everyone',
            ...(isHost ? ['lock'] : []),
          ],
          SHOW_JITSI_WATERMARK: false,
          DISABLE_FOCUS_ON_PROMO: true,
        },
        configOverrides: {
          startAudioOnly: false,
          disableAudioLevels: true,
          enableWelcomePage: false,
        },
      };

      const api = new jitsiAPI(
        'meet.jit.si',
        roomName,
        options
      );

      // ✅ Handle all event listeners with proper cleanup
      const handleVideoConferenceJoined = () => {
        console.log('User joined video conference');
      };

      const handleVideoConferenceLeft = () => {
        console.log('User left video conference');
        onClose();
      };

      const handleParticipantJoined = (participant: any) => {
        console.log('Participant joined:', participant);
      };

      const handleParticipantLeft = (participant: any) => {
        console.log('Participant left:', participant);
      };

      api.addEventListener('videoConferenceJoined', handleVideoConferenceJoined);
      api.addEventListener('videoConferenceLeft', handleVideoConferenceLeft);
      api.addEventListener('participantJoined', handleParticipantJoined);
      api.addEventListener('participantLeft', handleParticipantLeft);

      // ✅ Proper cleanup function
      return () => {
        try {
          api.removeEventListener('videoConferenceJoined', handleVideoConferenceJoined);
          api.removeEventListener('videoConferenceLeft', handleVideoConferenceLeft);
          api.removeEventListener('participantJoined', handleParticipantJoined);
          api.removeEventListener('participantLeft', handleParticipantLeft);
          api.dispose();
        } catch (err) {
          console.error('Error during Jitsi cleanup:', err);
        }
      };
    } catch (error) {
      console.error('Error initializing Jitsi:', error);
    }
  }, [joinUrl, containerRef, isHost, onClose]); // ✅ Include all dependencies

  return (
    <div className="video-meeting-room">
      <div className="video-room-header">
        <h2>Cuộc Họp Video</h2>
        <div className="video-room-actions">
          {isHost && (
            <button className="btn btn-danger" onClick={onEnd}>
              ⏹️ Kết Thúc
            </button>
          )}
          <button className="btn btn-secondary" onClick={onClose}>
            ✕ Đóng
          </button>
        </div>
      </div>

      <div className="video-room-container" ref={containerRef} />

      <div className="video-room-info">
        <p>
           <strong>Mẹo:</strong> Bạn đang sử dụng Jitsi Meet để họp video.
          Hỗ trợ ghi âm tự động khi được bật.
        </p>
      </div>

      <script src="https://meet.jit.si/external_api.js"></script>
    </div>
  );
};

export default VideoMeetingRoom;
