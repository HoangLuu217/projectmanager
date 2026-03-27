type ModalProps = {
	title: string;
	message: string;
	onClose: () => void;
	actionLabel?: string;
};

export const Modal = ({ title, message, onClose, actionLabel = 'OK' }: ModalProps) => {
	return (
		<div className="modal-overlay" onClick={onClose}>
			<div
				className="notification-modal notification-modal--simple"
				onClick={(event) => event.stopPropagation()}
			>
				<div className="notification-modal__header">
					<h3>{title}</h3>
				</div>
				<p className="notification-modal__content">{message}</p>
				<div className="notification-modal__actions">
					<button type="button" className="btn btn-primary" onClick={onClose}>
						{actionLabel}
					</button>
				</div>
			</div>
		</div>
	);
};
