use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use thiserror::Error;
use wasm_bindgen::prelude::*;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct IslandReplacement {
    pub id: String,
    pub html: String,
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum SpliceError {
    #[error("duplicate island marker id: {0}")]
    DuplicateMarker(String),
    #[error("missing replacement for island marker id: {0}")]
    MissingReplacement(String),
    #[error("replacement supplied for unknown island id: {0}")]
    UnusedReplacement(String),
    #[error("invalid replacement payload: {0}")]
    InvalidReplacementPayload(String),
}

pub fn splice_html(shell: &str, replacements: &[IslandReplacement]) -> Result<String, SpliceError> {
    let marker_regex = marker_regex();
    let replacement_map = replacement_map(replacements);
    let mut seen = HashSet::new();
    let mut output = String::with_capacity(shell.len());
    let mut cursor = 0;

    for capture in marker_regex.captures_iter(shell) {
        let marker_match = capture.get(0).expect("regex has whole match");
        let id = capture.name("id").expect("regex has id").as_str();

        if !seen.insert(id.to_string()) {
            return Err(SpliceError::DuplicateMarker(id.to_string()));
        }

        let Some(replacement) = replacement_map.get(id) else {
            return Err(SpliceError::MissingReplacement(id.to_string()));
        };

        output.push_str(&shell[cursor..marker_match.start()]);
        output.push_str(replacement);
        cursor = marker_match.end();
    }

    output.push_str(&shell[cursor..]);

    for id in replacement_map.keys() {
        if !seen.contains(id) {
            return Err(SpliceError::UnusedReplacement(id.clone()));
        }
    }

    Ok(output)
}

#[wasm_bindgen]
pub fn splice_islands_wasm(shell: &str, replacements_json: &str) -> Result<String, JsValue> {
    let replacements: Vec<IslandReplacement> =
        serde_json::from_str(replacements_json).map_err(|error| {
            JsValue::from_str(
                &SpliceError::InvalidReplacementPayload(error.to_string()).to_string(),
            )
        })?;

    splice_html(shell, &replacements).map_err(|error| JsValue::from_str(&error.to_string()))
}

fn marker_regex() -> Regex {
    Regex::new(r#"<vp-island\s+id=\"(?P<id>[A-Za-z0-9_-]+)\"\s*>\s*</vp-island>"#)
        .expect("marker regex compiles")
}

fn replacement_map(replacements: &[IslandReplacement]) -> HashMap<String, String> {
    replacements
        .iter()
        .map(|replacement| (replacement.id.clone(), replacement.html.clone()))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn replaces_island_markers_with_matching_fragments() {
        let shell = r#"<main><vp-island id="hero"></vp-island><p>middle</p><vp-island id="cart"></vp-island></main>"#;
        let replacements = vec![
            IslandReplacement {
                id: "hero".to_string(),
                html: "<section>Hero</section>".to_string(),
            },
            IslandReplacement {
                id: "cart".to_string(),
                html: "<div>Cart</div>".to_string(),
            },
        ];

        let output = splice_html(shell, &replacements).expect("shell splices");

        assert_eq!(
            output,
            "<main><section>Hero</section><p>middle</p><div>Cart</div></main>"
        );
    }

    #[test]
    fn rejects_duplicate_marker_ids() {
        let shell = r#"<vp-island id="hero"></vp-island><vp-island id="hero"></vp-island>"#;
        let replacements = vec![IslandReplacement {
            id: "hero".to_string(),
            html: "<section>Hero</section>".to_string(),
        }];

        let error = splice_html(shell, &replacements).expect_err("duplicate id fails");

        assert_eq!(error, SpliceError::DuplicateMarker("hero".to_string()));
    }

    #[test]
    fn rejects_missing_replacements() {
        let shell = r#"<vp-island id="hero"></vp-island>"#;

        let error = splice_html(shell, &[]).expect_err("missing replacement fails");

        assert_eq!(error, SpliceError::MissingReplacement("hero".to_string()));
    }

    #[test]
    fn rejects_unused_replacements() {
        let shell = r#"<vp-island id="hero"></vp-island>"#;
        let replacements = vec![
            IslandReplacement {
                id: "hero".to_string(),
                html: "<section>Hero</section>".to_string(),
            },
            IslandReplacement {
                id: "cart".to_string(),
                html: "<div>Cart</div>".to_string(),
            },
        ];

        let error = splice_html(shell, &replacements).expect_err("unused replacement fails");

        assert_eq!(error, SpliceError::UnusedReplacement("cart".to_string()));
    }
}
