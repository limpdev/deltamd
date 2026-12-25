declare module 'virtual:changelog' {
	const releases: import('./types.js').Release[];
	export default releases;
}
