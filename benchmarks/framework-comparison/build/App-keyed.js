import 'svelte/internal/init-operations';
import 'svelte/internal/disclose-version';
import * as $ from 'svelte/internal/client';

var root = $.from_html(`<li> </li>`);
var root_1 = $.from_html(`<ul></ul>`);

export default function App_keyed($$anchor, $$props) {
	$.push($$props, true);

	let rows = $.state($.proxy([]));

	function setRows(next) {
		$.set(rows, next, true);
	}

	var $$exports = { setRows };
	var ul = root_1();

	$.each(ul, 21, () => $.get(rows), (row) => row.id, ($$anchor, row) => {
		var li = root();
		var text = $.only_child(li, true);

		$.template_effect(() => {
			$.set_attribute(li, 'data-row', $.get(row).id);
			$.set_attribute(li, 'aria-selected', $.get(row).selected ? 'true' : undefined);
			$.set_text(text, $.get(row).label);
		});

		$.append($$anchor, li);
	});

	$.reset(ul);
	$.append($$anchor, ul);

	return $.pop($$exports);
}