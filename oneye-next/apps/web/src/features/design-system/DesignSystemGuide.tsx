import React, { useState } from 'react';

export function DesignSystemGuide(): JSX.Element {
	const [activeTab, setActiveTab] = useState('colors');
	const [isSaving, setIsSaving] = useState(false);
	const tabs = ['colors', 'typography', 'spacing', 'components', 'patterns', 'accessibility'];

	function handleSaveDemo(): void {
		setIsSaving(true);
		window.setTimeout(() => {
			setIsSaving(false);
		}, 1200);
	}

	return (
		<div style={{ padding: '2rem', fontFamily: 'var(--font-sans)', maxWidth: '1400px', margin: '0 auto' }}>
			<h1>Design System Guide</h1>
			<p style={{ color: 'var(--color-text-muted)', marginBottom: '2rem' }}>
				Comprehensive documentation of oneye's modern design system following accessibility and contemporary UI/UX best practices.
			</p>

			{/* Navigation Tabs */}
			<div className="tab-nav" role="tablist" aria-label="Design system sections">
				{tabs.map((tab) => (
					<button
						key={tab}
						id={`tab-${tab}`}
						role="tab"
						aria-selected={activeTab === tab}
						aria-controls={`panel-${tab}`}
						tabIndex={activeTab === tab ? 0 : -1}
						onClick={() => setActiveTab(tab)}
						className={`tab-trigger pressable${activeTab === tab ? ' is-active' : ''}`}
					>
						{tab}
					</button>
				))}
			</div>

			{/* Color System */}
			{activeTab === 'colors' && (
				<div id="panel-colors" role="tabpanel" aria-labelledby="tab-colors" className="panel-animate">
					<h2>Color Palette</h2>
					<p>Semantic color system with semantic meaning for UI elements.</p>

					<div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '2rem', marginTop: '2rem' }}>
						{/* Primary Colors */}
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Primary / Accent</h3>
							<div style={{ display: 'grid', gap: '1rem' }}>
								<ColorSwatch label="Base" color="#050505" />
								<ColorSwatch label="Hover" color="#121212" />
								<ColorSwatch label="Active" color="#000000" />
								<ColorSwatch label="Contrast" color="#ffffff" />
							</div>
						</section>

						{/* Semantic Colors */}
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Semantic States</h3>
							<div style={{ display: 'grid', gap: '1rem' }}>
								<ColorSwatch label="Success" color="#2e7d32" />
								<ColorSwatch label="Warning" color="#f39c12" />
								<ColorSwatch label="Danger" color="#c0392b" />
								<ColorSwatch label="Info" color="#9fa8b2" />
							</div>
						</section>

						{/* Neutral Colors */}
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Neutral / Surface</h3>
							<div style={{ display: 'grid', gap: '1rem' }}>
								<ColorSwatch label="Base" color="#f4f6f8" />
								<ColorSwatch label="Muted" color="#e3e8ee" />
								<ColorSwatch label="Text" color="#1f2a35" />
								<ColorSwatch label="Disabled" color="#bdc3c7" />
							</div>
						</section>
					</div>

					<div style={{ background: 'rgba(255, 255, 255, 0.07)', padding: '1.5rem', borderRadius: 'var(--radius-md)', marginTop: '2rem' }}>
						<strong>Color Usage Principles:</strong>
						<ul>
							<li>Use accent color for primary actions and focus states</li>
							<li>Use semantic colors (success, warning, danger) for user feedback</li>
							<li>Maintain sufficient contrast ratios (WCAG AA minimum 4.5:1)</li>
							<li>Reserve white for clear focus and contrast</li>
							<li>Use neutral grays for secondary hierarchy</li>
						</ul>
					</div>
				</div>
			)}

			{/* Typography */}
			{activeTab === 'typography' && (
				<div id="panel-typography" role="tabpanel" aria-labelledby="tab-typography" className="panel-animate">
					<h2>Typography System</h2>
					<p>Hierarchical type scales for clear information hierarchy.</p>

					<div style={{ display: 'grid', gap: '1.5rem', marginTop: '2rem' }}>
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Scale & Sizes</h3>
							<div style={{ display: 'grid', gap: '1rem' }}>
								<div>
									<div style={{ fontSize: '2rem', fontWeight: 700 }}>Large - 32px (2rem) Bold</div>
									<code style={{ color: 'var(--color-text-muted)' }}>H1 / Hero Text</code>
								</div>
								<div style={{ paddingTop: '1rem', borderTop: '1px solid var(--color-surface-muted)' }}>
									<div style={{ fontSize: '1.5rem', fontWeight: 600 }}>Medium - 24px (1.5rem) Semibold</div>
									<code style={{ color: 'var(--color-text-muted)' }}>H2 / Section Headers</code>
								</div>
								<div style={{ paddingTop: '1rem', borderTop: '1px solid var(--color-surface-muted)' }}>
									<div style={{ fontSize: '1.25rem', fontWeight: 600 }}>Regular - 20px (1.25rem) Semibold</div>
									<code style={{ color: 'var(--color-text-muted)' }}>H3 / Subsections</code>
								</div>
								<div style={{ paddingTop: '1rem', borderTop: '1px solid var(--color-surface-muted)' }}>
									<div style={{ fontSize: '1rem', fontWeight: 500 }}>Body - 16px (1rem) Medium</div>
									<code style={{ color: 'var(--color-text-muted)' }}>Emphasis Text / Labels</code>
								</div>
								<div style={{ paddingTop: '1rem', borderTop: '1px solid var(--color-surface-muted)' }}>
									<div style={{ fontSize: '0.95rem', fontWeight: 400 }}>Base - 15.2px (0.95rem) Normal</div>
									<code style={{ color: 'var(--color-text-muted)' }}>Body Copy / Descriptions</code>
								</div>
								<div style={{ paddingTop: '1rem', borderTop: '1px solid var(--color-surface-muted)' }}>
									<div style={{ fontSize: '0.85rem', fontWeight: 400, color: 'var(--color-text-muted)' }}>Small - 13.6px (0.85rem) Normal</div>
									<code style={{ color: 'var(--color-text-muted)' }}>Secondary Text / Hints</code>
								</div>
							</div>
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Font Weights</h3>
							<div style={{ display: 'grid', gap: '1rem' }}>
								<div style={{ fontWeight: 300 }}>300 Light - Used for large hero text</div>
								<div style={{ fontWeight: 400 }}>400 Normal - Default body text</div>
								<div style={{ fontWeight: 500 }}>500 Medium - Labels and emphasis</div>
								<div style={{ fontWeight: 600 }}>600 Semibold - Subheadings</div>
								<div style={{ fontWeight: 700 }}>700 Bold - Main headings</div>
							</div>
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Font Families</h3>
							<div style={{ display: 'grid', gap: '1rem' }}>
								<div style={{ fontFamily: 'var(--font-sans)' }}>
									<strong>IBM Plex Sans</strong> - Main interface font (serif, highly legible)
								</div>
								<div style={{ fontFamily: 'var(--font-mono)' }}>
									<strong>IBM Plex Mono</strong> - Code and terminal font (monospace)
								</div>
							</div>
						</section>
					</div>

					<div style={{ background: 'rgba(255, 255, 255, 0.07)', padding: '1.5rem', borderRadius: 'var(--radius-md)', marginTop: '2rem' }}>
						<strong>Typography Principles:</strong>
						<ul>
							<li>Use consistent font families across the platform</li>
							<li>Maintain hierarchy with weight and size variations</li>
							<li>Ensure minimum 16px base size for readability</li>
							<li>Use 1.5 line-height for body text (accessibility)</li>
							<li>Limit to 3 font weights per hierarchy level</li>
						</ul>
					</div>
				</div>
			)}

			{/* Spacing */}
			{activeTab === 'spacing' && (
				<div id="panel-spacing" role="tabpanel" aria-labelledby="tab-spacing" className="panel-animate">
					<h2>Spacing System</h2>
					<p>8px base unit for consistent, scalable spacing throughout the interface.</p>

					<div style={{ display: 'grid', gap: '1.5rem', marginTop: '2rem' }}>
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Spacing Scale</h3>
							{[
								{ name: 'xs', value: '4px', css: 'var(--spacing-xs)' },
								{ name: 'sm', value: '8px', css: 'var(--spacing-sm)' },
								{ name: 'md', value: '12px', css: 'var(--spacing-md)' },
								{ name: 'lg', value: '16px', css: 'var(--spacing-lg)' },
								{ name: 'xl', value: '24px', css: 'var(--spacing-xl)' },
								{ name: 'xxl', value: '32px', css: 'var(--spacing-xxl)' },
								{ name: 'xxxl', value: '48px', css: 'var(--spacing-xxxl)' },
							].map((space) => (
								<div key={space.name} style={{ marginBottom: '1rem' }}>
									<div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
										<div style={{
											width: space.value,
											height: '40px',
											background: 'var(--color-accent)',
											borderRadius: 'var(--radius-md)',
										}} />
										<div>
											<strong>{space.name}</strong> - {space.value} (CSS: <code>{space.css}</code>)
										</div>
									</div>
								</div>
							))}
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Common Patterns</h3>
							<ul>
								<li><strong>Padding:</strong> Use spacing-md to spacing-lg for container padding</li>
								<li><strong>Gap:</strong> Use spacing-sm to spacing-md for flex gaps</li>
								<li><strong>Margin:</strong> Use spacing-md to spacing-lg for vertical spacing</li>
								<li><strong>Border Radius:</strong> Use radius-md for buttons, radius-lg for cards</li>
							</ul>
						</section>
					</div>
				</div>
			)}

			{/* Components */}
			{activeTab === 'components' && (
				<div id="panel-components" role="tabpanel" aria-labelledby="tab-components" className="panel-animate">
					<h2>Component Library</h2>
					<p>Reusable, accessible components for consistent UI patterns.</p>

					<div style={{ display: 'grid', gap: '2rem', marginTop: '2rem' }}>
						{/* Buttons */}
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }} className="interactive-lift">
							<h3 style={{ marginTop: 0 }}>Button Variants</h3>
							<div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
								<button className="btn btn-primary pressable">Primary Button</button>
								<button className="btn btn-secondary">Secondary Button</button>
								<button className="btn btn-ghost">Ghost Button</button>
								<button className="btn btn-danger">Delete Action</button>
								<button className="btn btn-sm btn-primary">Small Button</button>
								<button className="btn btn-lg btn-primary">Large Button</button>
								<button className="btn btn-primary" disabled>Disabled Button</button>
								<button
									className={`btn btn-primary${isSaving ? ' is-loading' : ''}`}
									type="button"
									onClick={handleSaveDemo}
									disabled={isSaving}
								>
									{isSaving ? (
										<>
											<span className="loading-spinner" aria-hidden="true" />
											Saving...
										</>
									) : (
										'Save Changes'
									)}
								</button>
							</div>
						</section>

						{/* Badges */}
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Badges & Status</h3>
							<div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
								<span className="badge badge-primary">Primary</span>
								<span className="badge badge-success">Success</span>
								<span className="badge badge-warning">Warning</span>
								<span className="badge badge-danger">Danger</span>
								<span className="status-indicator is-online" title="Online"></span>
								<span className="status-indicator is-busy" title="Busy"></span>
								<div className="loading-spinner"></div>
							</div>
						</section>

						{/* Alerts */}
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Alerts & Feedback</h3>
							<div style={{ display: 'grid', gap: '1rem' }}>
								<div className="alert alert-success">✓ Success: Operation completed successfully</div>
								<div className="alert alert-error">✕ Error: Something went wrong</div>
								<div className="alert alert-warning">⚠ Warning: This action is irreversible</div>
								<div className="alert alert-info">ℹ Info: Here's some helpful information</div>
							</div>
						</section>

						{/* Common Input */}
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Form Inputs</h3>
							<div style={{ display: 'grid', gap: '1.5rem' }}>
								<div className="input-field">
									<label>Text Input</label>
									<input type="text" placeholder="Enter text..." />
									<span className="input-helper-text">This is a default input field</span>
								</div>
								<div className="input-field">
									<label>Textarea</label>
									<textarea placeholder="Enter longer text..."></textarea>
								</div>
								<div className="input-field">
									<label>Select</label>
									<select>
										<option>Choose an option</option>
										<option>Option 1</option>
										<option>Option 2</option>
									</select>
								</div>
							</div>
						</section>

						{/* Cards */}
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Cards & Sections</h3>
							<div className="card">
								<div className="card-header">
									<h4 className="card-title">Card Title</h4>
								</div>
								<div className="card-content">
									<p>This is a card component with header, content, and footer areas.</p>
								</div>
								<div className="card-footer">
									<button className="btn btn-ghost">Cancel</button>
									<button className="btn btn-primary">Confirm</button>
								</div>
							</div>
						</section>
					</div>
				</div>
			)}

			{/* Patterns */}
			{activeTab === 'patterns' && (
				<div id="panel-patterns" role="tabpanel" aria-labelledby="tab-patterns" className="panel-animate">
					<h2>Design Patterns</h2>
					<p>Common UI patterns and interaction models used throughout oneye.</p>

					<div style={{ display: 'grid', gap: '2rem', marginTop: '2rem' }}>
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>List Pattern</h3>
							<ul className="list-group">
								<li className="list-item">
									<span className="list-item-primary">Active Item (selected)</span>
									<span className="list-item-secondary">Secondary info</span>
								</li>
								<li className="list-item">
									<span className="list-item-primary">Default Item</span>
									<span className="list-item-secondary">Secondary info</span>
								</li>
								<li className="list-item">
									<span className="list-item-primary">Another Item</span>
									<span className="list-item-secondary">Secondary info</span>
								</li>
							</ul>
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Data Display Pattern</h3>
							<div className="section">
								<h4 style={{ margin: 0, marginBottom: '1rem' }}>System Information</h4>
								<div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.75rem 1.5rem' }}>
									<strong>Status:</strong>
									<span>Online</span>
									<strong>Version:</strong>
									<span>1.0.0</span>
									<strong>Updated:</strong>
									<span>12 hours ago</span>
								</div>
							</div>
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Loading State Pattern</h3>
							<div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
								<div className="skeleton" style={{ width: '150px', height: '40px' }}></div>
								<div>Skeleton loaders provide visual feedback while content loads</div>
							</div>
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Micro-interaction Pattern</h3>
							<div className="stagger-reveal" style={{ display: 'grid', gap: '0.75rem' }}>
								<div className="card interactive-lift">Lift on hover communicates clickability.</div>
								<div className="card interactive-lift">Press state confirms action intent.</div>
								<div className="card interactive-lift">Staggered reveals guide visual attention.</div>
							</div>
						</section>
					</div>
				</div>
			)}

			{/* Accessibility */}
			{activeTab === 'accessibility' && (
				<div id="panel-accessibility" role="tabpanel" aria-labelledby="tab-accessibility" className="panel-animate">
					<h2>Accessibility Guidelines</h2>
					<p>oneye follows WCAG 2.1 Level AA standards for inclusive design.</p>

					<div style={{ display: 'grid', gap: '1.5rem', marginTop: '2rem' }}>
						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Focus Management</h3>
							<ul>
								<li><strong>Focus Visible:</strong> All interactive elements have clear focus indicators (blue outline)</li>
								<li><strong>Tab Order:</strong> Logical tab order follows visual hierarchy (left→right, top→bottom)</li>
								<li><strong>Focus Trap:</strong> Modals trap focus within the dialog</li>
								<li><strong>Focus Restoration:</strong> Focus returns to trigger element after dialog closes</li>
							</ul>
							<div style={{ background: 'var(--color-surface)', padding: '1rem', borderRadius: 'var(--radius-md)', marginTop: '1rem' }}>
								<strong>Try it:</strong> Press <kbd>Tab</kbd> to navigate, <kbd>Enter</kbd> to activate buttons, <kbd>Escape</kbd> to close dialogs
							</div>
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Color Contrast</h3>
							<ul>
								<li><strong>Minimum Ratio 4.5:1</strong> for body text and interactive elements</li>
								<li><strong>Minimum Ratio 3:1</strong> for large text (18px+, bold)</li>
								<li><strong>Never use color alone</strong> to convey information (always use icons or text)</li>
								<li><strong>Test with:</strong> WebAIM Contrast Checker</li>
							</ul>
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Semantic HTML</h3>
							<ul>
								<li>Use <code>&lt;button&gt;</code> for clickable actions, not <code>&lt;div&gt;</code></li>
								<li>Use <code>&lt;a&gt;</code> for navigation links</li>
								<li>Use proper heading hierarchy (<code>h1→h2→h3</code>)</li>
								<li>Use <code>&lt;label&gt;</code> with form inputs</li>
								<li>Use <code>&lt;fieldset&gt;</code> and <code>&lt;legend&gt;</code> for grouped form controls</li>
							</ul>
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>ARIA Attributes</h3>
							<ul>
								<li><code>aria-label</code>: Describe purpose for screen readers on icon buttons</li>
								<li><code>aria-describedby</code>: Link helper text to form inputs</li>
								<li><code>aria-required="true"</code>: Mark required form fields</li>
								<li><code>aria-invalid="true"</code>: Indicate form validation errors</li>
								<li><code>aria-live</code>: Announce dynamic content updates</li>
								<li><code>role="alert"</code>: Announce error/success messages</li>
							</ul>
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Keyboard Navigation</h3>
							<ul>
								<li><strong>Tab:</strong> Move focus through interactive elements</li>
								<li><strong>Shift+Tab:</strong> Move focus backward</li>
								<li><strong>Enter/Space:</strong> Activate buttons and links</li>
								<li><strong>Arrow Keys:</strong> Navigate within menus, lists, tabs</li>
								<li><strong>Escape:</strong> Close modals and dropdowns</li>
							</ul>
						</section>

						<section style={{ background: 'white', padding: '1.5rem', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-md)' }}>
							<h3 style={{ marginTop: 0 }}>Testing Tools</h3>
							<ul>
								<li><strong>axe DevTools:</strong> Automated accessibility testing browser extension</li>
								<li><strong>WAVE:</strong> Web accessibility evaluation tool</li>
								<li><strong>Lighthouse:</strong> Built into Chrome DevTools</li>
								<li><strong>Screen Readers:</strong> NVDA (Windows), VoiceOver (macOS)</li>
								<li><strong>Keyboard Navigation:</strong> Test with keyboard only (no mouse)</li>
							</ul>
						</section>
					</div>

					<div style={{ background: 'rgba(46, 125, 50, 0.05)', padding: '1.5rem', borderRadius: 'var(--radius-md)', marginTop: '2rem' }}>
						<strong>✓ Your Responsibility:</strong>
						<ul>
							<li>Always use semantic HTML elements appropriately</li>
							<li>Provide text alternatives for images</li>
							<li>Test with keyboard navigation regularly</li>
							<li>Ensure color contrast is sufficient</li>
							<li>Use ARIA attributes correctly (don't over-use them)</li>
							<li>Test with actual assistive technologies</li>
						</ul>
					</div>
				</div>
			)}
		</div>
	);
}

function ColorSwatch({ label, color }: { label: string; color: string }): JSX.Element {
	return (
		<div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
			<div
				style={{
					width: '60px',
					height: '60px',
					background: color,
					border: '1px solid #ddd',
					borderRadius: 'var(--radius-md)',
				}}
			/>
			<div>
				<div style={{ fontWeight: 600 }}>{label}</div>
				<code style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>{color}</code>
			</div>
		</div>
	);
}
