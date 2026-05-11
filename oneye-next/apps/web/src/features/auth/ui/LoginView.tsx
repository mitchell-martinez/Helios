import { FormEvent, useState } from 'react';

type LoginViewProps = {
	onSubmit: (credentials: {
		username: string;
		password: string;
	}) => Promise<void>;
	error: string | null;
	loading: boolean;
};

export function LoginView({
	onSubmit,
	error,
	loading,
}: LoginViewProps): JSX.Element {
	const [username, setUsername] = useState('owner');
	const [password, setPassword] = useState('owner123!');

	async function handleSubmit(
		event: FormEvent<HTMLFormElement>,
	): Promise<void> {
		event.preventDefault();
		await onSubmit({ username, password });
	}

	return (
		<section className='login-screen'>
			<form className='login-card' onSubmit={handleSubmit}>
				<h2>Sign in to oneye</h2>
				<p>
					Default test users: owner/admin/member/viewer with password
					username123!
				</p>
				<label>
					Username
					<input
						type='text'
						value={username}
						onChange={(event) => setUsername(event.target.value)}
						autoComplete='username'
						required
					/>
				</label>
				<label>
					Password
					<input
						type='password'
						value={password}
						onChange={(event) => setPassword(event.target.value)}
						autoComplete='current-password'
						required
					/>
				</label>
				{error && <p className='error'>{error}</p>}
				<button type='submit' disabled={loading}>
					{loading ? 'Signing in...' : 'Sign in'}
				</button>
			</form>
		</section>
	);
}
