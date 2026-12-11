/**
 * ============================================================
 * D/S STUDIO
 * Storage Integration Testing
 * Phase 8.2 - Block G
 *
 * Local environment only.
 * No service_role or secret key required.
 * ============================================================
 */

import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";


// ============================================================
// 01. ENVIRONMENT CONFIGURATION
// ============================================================

const CONFIG = {
    url: "http://127.0.0.1:54321",

    publishableKey:
        process.env.DS_TEST_PUBLISHABLE_KEY,

    adminEmail:
        "admin@ds-studio.test",

    adminPassword:
        process.env.DS_TEST_ADMIN_PASSWORD,

    clientEmail:
        "client@ds-studio.test",

    clientPassword:
        process.env.DS_TEST_CLIENT_PASSWORD,

    adminId:
        "27bfd2b3-6845-4b7e-ba46-2605f97da169",

    clientId:
        "53cefe61-40ea-4a41-b9bc-45cd83dceceb",

    projectId:
        "abdcf019-50f0-45b4-88fa-d67540ec7f30",

    companyId:
        "1b477ce6-7645-48ee-933e-2b052a170c8b",

    avatarBucket:
        "ds-profile-avatars",

    logoBucket:
        "ds-company-logos"
};


if (
    !CONFIG.publishableKey ||
    !CONFIG.adminPassword ||
    !CONFIG.clientPassword
) {
    console.error(
        "Missing required test environment variables."
    );

    process.exit(1);
}


if (
    CONFIG.url !== "http://127.0.0.1:54321"
) {
    throw new Error(
        "Storage tests must run against local Supabase."
    );
}


if (
    !CONFIG.publishableKey.startsWith(
        "sb_publishable_"
    )
) {
    throw new Error(
        "A publishable key is required."
    );
}


// ============================================================
// 02. SUPABASE CLIENTS
// ============================================================

function createTestClient() {

    return createClient(
        CONFIG.url,
        CONFIG.publishableKey,
        {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false
            }
        }
    );

}


const admin = createTestClient();

const client = createTestClient();

const anonymous = createTestClient();


// ============================================================
// 03. TEST IMAGE AND OBJECT PATHS
// ============================================================

// Small PNG image used exclusively for testing.

const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII=",
    "base64"
);


const PATHS = {

    adminAvatar:
        `${CONFIG.adminId}/${randomUUID()}.png`,

    clientAvatar:
        `${CONFIG.clientId}/${randomUUID()}.png`,

    companyLogo:
        `${CONFIG.companyId}/${randomUUID()}.png`,

    unauthorizedAvatar:
        `${CONFIG.adminId}/${randomUUID()}.png`,

    unauthorizedLogo:
        `${CONFIG.companyId}/${randomUUID()}.png`,

    unrelatedCompanyLogo:
        `${randomUUID()}/${randomUUID()}.png`,

    invalidAvatar:
        `${CONFIG.clientId}/${randomUUID()}.svg`,

    invalidMimeAvatar:
        `${CONFIG.clientId}/${randomUUID()}.png`,

    oversizedAvatar:
        `${CONFIG.clientId}/${randomUUID()}.png`,

    replacementAvatar:
        `${CONFIG.clientId}/${randomUUID()}.png`

};


// ============================================================
// 04. TEST REPORTING
// ============================================================

const results = [];

let adminAuthenticated = false;

let clientAuthenticated = false;


function section(title) {

    console.log(
        "\n============================================================"
    );

    console.log(title);

    console.log(
        "============================================================"
    );

}


async function test(id, title, callback) {

    try {

        await callback();

        results.push({
            id,
            title,
            status: "PASS"
        });

        console.log(
            `[PASS] ${id} - ${title}`
        );

    } catch (error) {

        results.push({
            id,
            title,
            status: "FAIL"
        });

        console.error(
            `[FAIL] ${id} - ${title}`
        );

        console.error(
            `       ${error.message}`
        );

    }

}


function requireSuccess(result) {

    if (result.error) {

        throw new Error(
            result.error.message
        );

    }

    return result.data;

}


function requireDenied(result) {

    assert.ok(
        result.error,
        "Expected operation to be denied."
    );

    console.log(
        `       Expected denial: ${result.error.message}`
    );

}


// ============================================================
// 05. STORAGE HELPERS
// ============================================================

async function upload(
    user,
    bucket,
    path,
    options = {}
) {

    return user.storage
        .from(bucket)
        .upload(
            path,
            options.body ?? PNG,
            {
                contentType:
                    options.contentType ?? "image/png",

                cacheControl: "60",

                upsert:
                    options.upsert ?? false
            }
        );

}


async function download(
    user,
    bucket,
    path
) {

    return user.storage
        .from(bucket)
        .download(path);

}


async function remove(
    user,
    bucket,
    path
) {

    return user.storage
        .from(bucket)
        .remove([path]);

}


async function assertImageExists(
    user,
    bucket,
    path
) {

    const result = await download(
        user,
        bucket,
        path
    );

    const blob = requireSuccess(result);

    const bytes = Buffer.from(
        await blob.arrayBuffer()
    );

    assert.deepEqual(
        bytes,
        PNG,
        "Downloaded image differs from original."
    );

}


async function assertImageMissing(
    user,
    bucket,
    path
) {

    const result = await download(
        user,
        bucket,
        path
    );

    requireDenied(result);

}


async function assertDeleteDenied(
    unauthorizedUser,
    authorizedUser,
    bucket,
    path
) {

    const result = await remove(
        unauthorizedUser,
        bucket,
        path
    );

    if (result.error) {

        console.log(
            `       Delete rejected: ${result.error.message}`
        );

    } else {

        console.log(
            "       Delete response received."
        );

    }

    // Storage may return an empty successful response
    // for objects the user is not allowed to delete.
    //
    // Verify that the original object still exists.

    await assertImageExists(
        authorizedUser,
        bucket,
        path
    );

}


async function assertDeleteAllowed(
    user,
    bucket,
    path
) {

    await assertImageExists(
        user,
        bucket,
        path
    );

    requireSuccess(
        await remove(
            user,
            bucket,
            path
        )
    );

    await assertImageMissing(
        user,
        bucket,
        path
    );

}


// ============================================================
// 06. AUTHENTICATION
// ============================================================

async function authenticate() {

    section("AUTHENTICATION");


    await test(
        "G1",
        "Admin authentication",
        async () => {

            const data = requireSuccess(
                await admin.auth.signInWithPassword({
                    email: CONFIG.adminEmail,
                    password: CONFIG.adminPassword
                })
            );

            assert.equal(
                data.user.id,
                CONFIG.adminId
            );

            assert.ok(data.session);

            assert.equal(
                requireSuccess(
                    await admin.rpc("ds_is_admin")
                ),
                true
            );

            adminAuthenticated = true;

        }
    );


    await test(
        "G2",
        "Client authentication",
        async () => {

            const data = requireSuccess(
                await client.auth.signInWithPassword({
                    email: CONFIG.clientEmail,
                    password: CONFIG.clientPassword
                })
            );

            assert.equal(
                data.user.id,
                CONFIG.clientId
            );

            assert.ok(data.session);

            assert.equal(
                requireSuccess(
                    await client.rpc("ds_is_client")
                ),
                true
            );

            clientAuthenticated = true;

        }
    );


    if (
        !adminAuthenticated ||
        !clientAuthenticated
    ) {

        throw new Error(
            "Authentication failed. Storage tests aborted."
        );

    }

}


// ============================================================
// 07. PROFILE AVATAR TESTS
// ============================================================

async function testAvatars() {

    section("PROFILE AVATARS");


    await test(
        "G3.1",
        "Admin uploads own avatar",
        async () => {

            requireSuccess(
                await upload(
                    admin,
                    CONFIG.avatarBucket,
                    PATHS.adminAvatar
                )
            );

            await assertImageExists(
                admin,
                CONFIG.avatarBucket,
                PATHS.adminAvatar
            );

        }
    );


    await test(
        "G3.2",
        "Client uploads own avatar",
        async () => {

            requireSuccess(
                await upload(
                    client,
                    CONFIG.avatarBucket,
                    PATHS.clientAvatar
                )
            );

            await assertImageExists(
                client,
                CONFIG.avatarBucket,
                PATHS.clientAvatar
            );

        }
    );


    await test(
        "G3.3",
        "Shared avatar visibility",
        async () => {

            await assertImageExists(
                client,
                CONFIG.avatarBucket,
                PATHS.adminAvatar
            );

            await assertImageExists(
                admin,
                CONFIG.avatarBucket,
                PATHS.clientAvatar
            );

        }
    );


    await test(
        "G4",
        "Client cannot upload another user's avatar",
        async () => {

            requireDenied(
                await upload(
                    client,
                    CONFIG.avatarBucket,
                    PATHS.unauthorizedAvatar
                )
            );

        }
    );

}


// ============================================================
// 08. COMPANY LOGO TESTS
// ============================================================

async function testCompanyLogos() {

    section("COMPANY LOGOS");


    await test(
        "G5.1",
        "Admin uploads authorized company logo",
        async () => {

            requireSuccess(
                await upload(
                    admin,
                    CONFIG.logoBucket,
                    PATHS.companyLogo
                )
            );

            await assertImageExists(
                admin,
                CONFIG.logoBucket,
                PATHS.companyLogo
            );

        }
    );


    await test(
        "G5.2",
        "Client downloads authorized company logo",
        async () => {

            await assertImageExists(
                client,
                CONFIG.logoBucket,
                PATHS.companyLogo
            );

        }
    );


    await test(
        "G6.1",
        "Client cannot upload company logo",
        async () => {

            requireDenied(
                await upload(
                    client,
                    CONFIG.logoBucket,
                    PATHS.unauthorizedLogo
                )
            );

        }
    );


    await test(
        "G6.2",
        "Admin cannot upload unrelated company logo",
        async () => {

            requireDenied(
                await upload(
                    admin,
                    CONFIG.logoBucket,
                    PATHS.unrelatedCompanyLogo
                )
            );

        }
    );

}


// ============================================================
// 09. SIGNED URL TESTS
// ============================================================

async function testSignedUrls() {

    section("SIGNED URLS");


    await test(
        "G7.1",
        "Admin generates signed avatar URL",
        async () => {

            const data = requireSuccess(
                await admin.storage
                    .from(CONFIG.avatarBucket)
                    .createSignedUrl(
                        PATHS.adminAvatar,
                        60
                    )
            );

            assert.ok(data.signedUrl);

            const response = await fetch(
                data.signedUrl
            );

            assert.equal(response.ok, true);

            assert.deepEqual(
                Buffer.from(
                    await response.arrayBuffer()
                ),
                PNG
            );

        }
    );


    await test(
        "G7.2",
        "Client generates signed company logo URL",
        async () => {

            const data = requireSuccess(
                await client.storage
                    .from(CONFIG.logoBucket)
                    .createSignedUrl(
                        PATHS.companyLogo,
                        60
                    )
            );

            assert.ok(data.signedUrl);

            const response = await fetch(
                data.signedUrl
            );

            assert.equal(response.ok, true);

            assert.deepEqual(
                Buffer.from(
                    await response.arrayBuffer()
                ),
                PNG
            );

        }
    );


    await test(
        "G7.3",
        "Anonymous user cannot generate signed URL",
        async () => {

            requireDenied(
                await anonymous.storage
                    .from(CONFIG.avatarBucket)
                    .createSignedUrl(
                        PATHS.adminAvatar,
                        60
                    )
            );

        }
    );

}


// ============================================================
// 10. ANONYMOUS ACCESS TESTS
// ============================================================

async function testAnonymousAccess() {

    section("ANONYMOUS ACCESS");


    await test(
        "G8.1",
        "Anonymous avatar download denied",
        async () => {

            await assertImageMissing(
                anonymous,
                CONFIG.avatarBucket,
                PATHS.adminAvatar
            );

        }
    );


    await test(
        "G8.2",
        "Anonymous company logo download denied",
        async () => {

            await assertImageMissing(
                anonymous,
                CONFIG.logoBucket,
                PATHS.companyLogo
            );

        }
    );


    await test(
        "G8.3",
        "Private bucket public URL denied",
        async () => {

            const { data } = anonymous.storage
                .from(CONFIG.avatarBucket)
                .getPublicUrl(
                    PATHS.adminAvatar
                );

            const response = await fetch(
                data.publicUrl
            );

            assert.equal(
                response.ok,
                false
            );

        }
    );

}


// ============================================================
// 11. UPLOAD VALIDATION TESTS
// ============================================================

async function testUploadValidation() {

    section("UPLOAD VALIDATION");


    await test(
        "G9.1",
        "Existing avatar overwrite denied",
        async () => {

            requireDenied(
                await upload(
                    admin,
                    CONFIG.avatarBucket,
                    PATHS.adminAvatar,
                    {
                        upsert: true
                    }
                )
            );

            await assertImageExists(
                admin,
                CONFIG.avatarBucket,
                PATHS.adminAvatar
            );

        }
    );


    await test(
        "G9.2",
        "Invalid file extension denied",
        async () => {

            requireDenied(
                await upload(
                    client,
                    CONFIG.avatarBucket,
                    PATHS.invalidAvatar
                )
            );

        }
    );


    await test(
        "G9.3",
        "Unsupported MIME type denied",
        async () => {

            requireDenied(
                await upload(
                    client,
                    CONFIG.avatarBucket,
                    PATHS.invalidMimeAvatar,
                    {
                        body: Buffer.from(
                            "Unsupported document"
                        ),

                        contentType:
                            "application/pdf"
                    }
                )
            );

        }
    );


    await test(
        "G9.4",
        "Avatar exceeding 2 MiB denied",
        async () => {

            requireDenied(
                await upload(
                    client,
                    CONFIG.avatarBucket,
                    PATHS.oversizedAvatar,
                    {
                        body: Buffer.alloc(
                            2 * 1024 * 1024 + 1
                        )
                    }
                )
            );

        }
    );

}


// ============================================================
// 12. DELETE AUTHORIZATION TESTS
// ============================================================

async function testDeleteAuthorization() {

    section("DELETE AUTHORIZATION");


    await test(
        "G10",
        "Client cannot delete admin avatar",
        async () => {

            await assertDeleteDenied(
                client,
                admin,
                CONFIG.avatarBucket,
                PATHS.adminAvatar
            );

        }
    );


    await test(
        "G11",
        "Client can delete own avatar",
        async () => {

            await assertDeleteAllowed(
                client,
                CONFIG.avatarBucket,
                PATHS.clientAvatar
            );

        }
    );


    await test(
        "G12",
        "Client cannot delete company logo",
        async () => {

            await assertDeleteDenied(
                client,
                admin,
                CONFIG.logoBucket,
                PATHS.companyLogo
            );

        }
    );


    await test(
        "G13",
        "Admin can delete company logo",
        async () => {

            await assertDeleteAllowed(
                admin,
                CONFIG.logoBucket,
                PATHS.companyLogo
            );

        }
    );

}


// ============================================================
// 13. IMAGE REPLACEMENT
// ============================================================

async function testImageReplacement() {

    section("IMAGE REPLACEMENT");


    await test(
        "G14.1",
        "Upload replacement avatar with unique path",
        async () => {

            requireSuccess(
                await upload(
                    client,
                    CONFIG.avatarBucket,
                    PATHS.clientAvatar
                )
            );

            requireSuccess(
                await upload(
                    client,
                    CONFIG.avatarBucket,
                    PATHS.replacementAvatar
                )
            );

            await assertImageExists(
                client,
                CONFIG.avatarBucket,
                PATHS.replacementAvatar
            );

        }
    );


    await test(
        "G14.2",
        "Remove old avatar and preserve replacement",
        async () => {

            await assertDeleteAllowed(
                client,
                CONFIG.avatarBucket,
                PATHS.clientAvatar
            );

            await assertImageExists(
                client,
                CONFIG.avatarBucket,
                PATHS.replacementAvatar
            );

        }
    );

}


// ============================================================
// 14. STORAGE CLEANUP
// ============================================================

async function cleanup() {

    section("STORAGE CLEANUP");


    const cleanupTargets = [

        {
            user: admin,
            bucket: CONFIG.avatarBucket,
            paths: [
                PATHS.adminAvatar,
                PATHS.unauthorizedAvatar
            ]
        },

        {
            user: client,
            bucket: CONFIG.avatarBucket,
            paths: [
                PATHS.clientAvatar,
                PATHS.replacementAvatar,
                PATHS.invalidAvatar,
                PATHS.invalidMimeAvatar,
                PATHS.oversizedAvatar
            ]
        },

        {
            user: admin,
            bucket: CONFIG.logoBucket,
            paths: [
                PATHS.companyLogo,
                PATHS.unauthorizedLogo,
                PATHS.unrelatedCompanyLogo
            ]
        }

    ];


    await test(
        "G15",
        "Remove test objects",
        async () => {

            for (const target of cleanupTargets) {

                if (
                    target.user === admin &&
                    !adminAuthenticated
                ) {
                    continue;
                }

                if (
                    target.user === client &&
                    !clientAuthenticated
                ) {
                    continue;
                }

                for (const path of target.paths) {

                    const result = await remove(
                        target.user,
                        target.bucket,
                        path
                    );

                    if (result.error) {

                        console.warn(
                            `       Cleanup warning: ${result.error.message}`
                        );

                    }

                }

            }


            const directories = [

                {
                    user: admin,
                    bucket: CONFIG.avatarBucket,
                    owner: CONFIG.adminId
                },

                {
                    user: client,
                    bucket: CONFIG.avatarBucket,
                    owner: CONFIG.clientId
                },

                {
                    user: admin,
                    bucket: CONFIG.logoBucket,
                    owner: CONFIG.companyId
                }

            ];


            const testPaths = new Set(
                Object.values(PATHS)
            );


            for (const directory of directories) {

                if (
                    directory.user === admin &&
                    !adminAuthenticated
                ) {
                    continue;
                }

                if (
                    directory.user === client &&
                    !clientAuthenticated
                ) {
                    continue;
                }

                const objects = requireSuccess(
                    await directory.user.storage
                        .from(directory.bucket)
                        .list(
                            directory.owner,
                            {
                                limit: 100
                            }
                        )
                );

                const remaining = objects.filter(
                    (object) => testPaths.has(
                        `${directory.owner}/${object.name}`
                    )
                );

                assert.equal(
                    remaining.length,
                    0,
                    "Test objects remain in Storage."
                );

            }

            assert.ok(
                adminAuthenticated &&
                clientAuthenticated,
                "Cleanup could not be fully verified."
            );

        }
    );

}


// ============================================================
// 15. FINAL REPORT
// ============================================================

function report() {

    section("FINAL STORAGE TEST REPORT");


    const passed = results.filter(
        (result) => result.status === "PASS"
    ).length;


    const failed = results.filter(
        (result) => result.status === "FAIL"
    ).length;


    console.table(results);


    console.log(`Total tests: ${results.length}`);

    console.log(`Passed:      ${passed}`);

    console.log(`Failed:      ${failed}`);


    if (failed > 0) {

        console.log(
            "\nSTORAGE INTEGRATION TESTS: FAILED"
        );

        process.exitCode = 1;

    } else {

        console.log(
            "\nSTORAGE INTEGRATION TESTS: PASSED"
        );

    }

}


// ============================================================
// 16. MAIN EXECUTION
// ============================================================

async function main() {

    section(
        "D/S STUDIO - PHASE 8.2 STORAGE INTEGRATION"
    );

    console.log(
        `Environment: ${CONFIG.url}`
    );

    console.log(
        "Authentication: Publishable key + user sessions"
    );


    try {

        await authenticate();

        await testAvatars();

        await testCompanyLogos();

        await testSignedUrls();

        await testAnonymousAccess();

        await testUploadValidation();

        await testDeleteAuthorization();

        await testImageReplacement();

    } catch (error) {

        console.error(
            `\nFatal error: ${error.message}`
        );

        process.exitCode = 1;

    } finally {

        await cleanup();

        if (adminAuthenticated) {
            await admin.auth.signOut();
        }

        if (clientAuthenticated) {
            await client.auth.signOut();
        }

        report();

    }

}


await main();


// ============================================================
// END OF STORAGE INTEGRATION TESTS
// ============================================================