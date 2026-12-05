pub fn agent_roles() -> &'static [(&'static str, &'static str)] {
    &[
        ("architect", "System design and component boundaries"),
        ("coder", "Focused implementation and verification"),
        ("debugger", "Root-cause investigation and regression fixes"),
        ("planner", "Ordered steps and acceptance criteria"),
        ("researcher", "Targeted repository and documentation research"),
        ("reviewer", "Severity-ordered findings and risk analysis"),
        ("tester", "Behavior-focused test design and execution"),
    ]
}