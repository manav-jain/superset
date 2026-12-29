/**
 * Superset MJ for iOS (fork build): installs beside the App Store app. Build
 * with `bun run ios:mj`.
 *
 * A free Apple team cannot sign push, Sign in with Apple or associated
 * domains, so their plugins and entitlements are left out. Over-the-air updates
 * are off because the update channel serves the official app.
 */

const { withEntitlementsPlist } = require("expo/config-plugins");

const NAME = "Superset MJ";
const BUNDLE_ID = "com.superset.mobile.mj";
const UNSIGNABLE_PLUGINS = ["expo-apple-authentication", "expo-notifications"];
const UNSIGNABLE_ENTITLEMENTS = [
	"aps-environment",
	"com.apple.developer.applesignin",
];

// Expo applies those two plugins by itself when the packages are installed.
const withoutUnsignable = (config) =>
	withEntitlementsPlist(config, (config) => {
		for (const key of UNSIGNABLE_ENTITLEMENTS) delete config.modResults[key];
		return config;
	});

function toMjConfig(base) {
	return {
		...base,
		name: NAME,
		icon: "../desktop/src/resources/build/icons/icon-dev.png",
		owner: undefined,
		runtimeVersion: undefined,
		updates: { enabled: false },
		extra: { router: {} },
		ios: {
			...base.ios,
			appleTeamId: "EGN45EPXV9",
			bundleIdentifier: BUNDLE_ID,
			associatedDomains: undefined,
			usesAppleSignIn: false,
			entitlements: {
				"com.apple.security.application-groups": [`group.${BUNDLE_ID}`],
			},
			infoPlist: { ...base.ios.infoPlist, CFBundleDisplayName: NAME },
		},
		// First in the list runs last.
		plugins: [
			withoutUnsignable,
			...base.plugins.filter(
				(plugin) => !UNSIGNABLE_PLUGINS.includes([plugin].flat()[0]),
			),
		],
	};
}

module.exports = { toMjConfig };
