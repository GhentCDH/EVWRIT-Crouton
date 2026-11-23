<template>
  <h2 :id="sectionId" :data-text-section="section" tabindex="-1" class="workspace-section">{{ title }}</h2>
</template>

<script setup lang="ts">
import { useId } from 'vue';
defineProps<{ section: string; title: string }>();
const sectionId = `text-section-${useId()}`;
</script>
