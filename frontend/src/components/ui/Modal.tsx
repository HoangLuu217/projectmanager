type ModalProps = {
	title: string;
	message: string;
	onClose: () => void;
	actionLabel?: string;
};

export const Modal = ({ title, message, onClose, actionLabel = 'OK' }: ModalProps) => {
	return (
		<div className="modal-overlay" onClick={onClose}>
			<div className="notification-modal" onClick={(event) => event.stopPropagation()}>
				<div className="notification-modal__header">
					<h3>{title}</h3>
					<button
						type="button"
						className="icon-button"
						onClick={onClose}
						aria-label="Close modal"
					>
						<i className="bi bi-x-lg" aria-hidden="true" />
					</button>
				</div>
				<p className="notification-modal__content">{message}</p>
				<div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
					<button type="button" className="btn btn-primary" onClick={onClose}>
						{actionLabel}
					</button>
				</div>
			</div>
		</div>
	);
};
