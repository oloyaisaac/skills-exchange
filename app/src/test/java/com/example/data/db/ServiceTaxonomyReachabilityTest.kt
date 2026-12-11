package com.example.data.db

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * T12: the dashboard rail must be able to reach every service in the catalogue.
 *
 * Before this, the rail (`FilterBar.kt`) offered seven hardcoded chips -- "Plumbing", "Electrical",
 * "Mechanic", "Tutoring", "Cleaning", "Carpentry", "Gardening". Against the 125-service catalogue
 * that meant:
 *
 *   - only "Cleaning" was a category; five chips were skill families; "Mechanic" was neither;
 *   - the "Technology", "Automotive" and "Personal" categories had no chip at all;
 *   - 53 of 125 services were reachable and 72 were invisible.
 *
 * These tests pin the bridge that fixes it, and pin the totals so the catalogue cannot silently
 * shrink.
 */
class ServiceTaxonomyReachabilityTest {

    @Test
    fun `the catalogue still has its five categories and 125 services`() {
        assertEquals(125, ServiceTaxonomyCatalog.services.size)
        assertEquals(
            listOf("Construction", "Cleaning", "Technology", "Automotive", "Personal"),
            ServiceTaxonomyCatalog.categories
        )
    }

    @Test
    fun `every category resolves to itself`() {
        for (category in ServiceTaxonomyCatalog.categories) {
            assertEquals(category, ServiceTaxonomyCatalog.resolveCategory(category))
        }
    }

    @Test
    fun `every skill family resolves to its category`() {
        for (family in ServiceTaxonomyCatalog.families) {
            val category = ServiceTaxonomyCatalog.resolveCategory(family)
            assertNotNull("family '$family' resolved to no category", category)
            assertTrue(
                "family '$family' resolved to '$category', which does not contain it",
                ServiceTaxonomyCatalog.services.any {
                    it.skillFamily == family && it.category == category
                }
            )
        }
    }

    @Test
    fun `every one of the 125 services is reachable from a category`() {
        // This is the actual acceptance criterion: no service may be orphaned.
        val reachable = ServiceTaxonomyCatalog.categories
            .flatMap { ServiceTaxonomyCatalog.getServicesByCategory(it) }
            .map { it.id }
            .toSet()
        assertEquals(
            "every service must belong to a reachable category",
            125,
            reachable.size
        )
    }

    @Test
    fun `every service name resolves to its own category`() {
        for (service in ServiceTaxonomyCatalog.services) {
            assertEquals(
                "service '${service.name}' resolved wrongly",
                service.category,
                ServiceTaxonomyCatalog.resolveCategory(service.name)
            )
        }
    }

    @Test
    fun `the legacy provider vocabulary still resolves`() {
        // These strings are already written into service_provider rows by previous releases, so a
        // rename would make existing providers disappear from every category filter.
        assertEquals("Construction", ServiceTaxonomyCatalog.resolveCategory("Plumbing"))
        assertEquals("Construction", ServiceTaxonomyCatalog.resolveCategory("Electrical"))
        assertEquals("Construction", ServiceTaxonomyCatalog.resolveCategory("Carpentry"))
        assertEquals("Cleaning", ServiceTaxonomyCatalog.resolveCategory("Gardening"))
        assertEquals("Automotive", ServiceTaxonomyCatalog.resolveCategory("Mechanic"))
        assertEquals("Personal", ServiceTaxonomyCatalog.resolveCategory("Tutoring"))
        assertEquals("Cleaning", ServiceTaxonomyCatalog.resolveCategory("Cleaning"))
    }

    @Test
    fun `Mechanic resolves to a real family rather than nothing`() {
        // "Mechanic" is not a family in the catalogue; it is what the app has always said. It maps
        // deliberately to VehicleRepair rather than being dropped.
        assertEquals("Automotive", ServiceTaxonomyCatalog.resolveCategory("Mechanic"))
        assertEquals("VehicleRepair", ServiceTaxonomyCatalog.resolveFamily("Mechanic"))
    }

    @Test
    fun `resolution is case and whitespace tolerant`() {
        assertEquals("Construction", ServiceTaxonomyCatalog.resolveCategory("  plumbing  "))
        assertEquals("Construction", ServiceTaxonomyCatalog.resolveCategory("PLUMBING"))
        assertEquals("Automotive", ServiceTaxonomyCatalog.resolveCategory("mechanic"))
    }

    @Test
    fun `unknown labels resolve to null rather than to a wrong category`() {
        // The important property: a chip for a service that does not exist must not silently
        // "match" a category and show unrelated providers.
        assertNull(ServiceTaxonomyCatalog.resolveCategory("Underwater Basket Weaving"))
        assertNull(ServiceTaxonomyCatalog.resolveCategory(""))
        assertNull(ServiceTaxonomyCatalog.resolveCategory(null))
        assertNull(ServiceTaxonomyCatalog.resolveCategory("   "))
    }

    @Test
    fun `familiesIn returns only that category's families`() {
        val construction = ServiceTaxonomyCatalog.familiesIn("Construction")
        assertTrue(construction.contains("Plumbing"))
        assertTrue(construction.contains("Electrical"))
        // Tutoring is Personal, not Construction.
        assertTrue(!construction.contains("Tutoring"))
    }

    @Test
    fun `all 22 skill families are expressible`() {
        assertEquals(22, ServiceTaxonomyCatalog.families.size)
    }
}
